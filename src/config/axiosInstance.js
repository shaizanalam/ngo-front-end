import axios from 'axios'
import API_BASE_URL from './apiConfig'
import { getCachedResponse, setCachedResponse, addQueuedRequest } from '@/utils/indexedDB'
import useAuthStore from '@/store/authStore'

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
})

const getCacheKey = (config) => {
  const url = config.url || ''
  const params = config.params ? JSON.stringify(config.params) : ''
  return `${url}?${params}`
}

api.interceptors.request.use(
  async (config) => {
    // Check token from Zustand store first, fallback to localStorage
    const storeToken = useAuthStore.getState()?.token
    let token = storeToken || localStorage.getItem('token')

    if (!token) {
      try {
        const persisted = JSON.parse(localStorage.getItem('rescuepulse-auth') || '{}')
        token = persisted?.state?.token || null
      } catch {
        // ignore json parse error
      }
    }

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    // When uploading FormData (multipart), remove Content-Type so Axios/browser
    // automatically attaches the multipart/form-data boundary parameter.
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      delete config.headers['Content-Type']
    }

    const isSkipSync = config.headers?.['x-skip-offline-queue'] === 'true'
    if (isSkipSync && config.headers) {
      delete config.headers['x-skip-offline-queue']
    }
    if (config.headers?.['x-skip-cache'] !== undefined) {
      delete config.headers['x-skip-cache']
    }

    // Check if offline
    if (typeof navigator !== 'undefined' && !navigator.onLine && !isSkipSync) {
      if (config.method?.toLowerCase() === 'get') {
        // Intercept GET and handle offline caching in response error interceptor
        throw { config, isCachedGet: true }
      } else {
        // Intercept POST/PUT/PATCH/DELETE and queue request
        try {
          const serializableHeaders = { ...config.headers }
          delete serializableHeaders.Authorization // Don't persist authorization token if it changes

          await addQueuedRequest({
            url: config.url || '',
            method: config.method || 'post',
            data: config.data,
            headers: serializableHeaders,
          })
          throw { config, isQueuedWrite: true }
        } catch (err) {
          throw err
        }
      }
    }

    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  async (response) => {
    // Cache GET requests responses when online (skip binary/blob downloads & explicit no-cache)
    const isBinaryResponse =
      response.config.responseType === 'blob' || response.config.responseType === 'arraybuffer'
    const skipCache = response.config.headers?.['x-skip-cache'] === 'true'
    if (response.config.method?.toLowerCase() === 'get' && !isBinaryResponse && !skipCache) {
      const cacheKey = getCacheKey(response.config)
      await setCachedResponse(cacheKey, response.data)
    }
    return response
  },
  async (error) => {
    const config = error?.config

    // Handle intercepted offline GET requests
    if (error?.isCachedGet && config) {
      const cacheKey = getCacheKey(config)
      const cachedData = await getCachedResponse(cacheKey)
      if (cachedData !== null) {
        return {
          data: cachedData,
          status: 200,
          statusText: 'OK (Cached)',
          headers: {},
          config,
        }
      }
      return Promise.reject(new Error('Offline: Requested resource is not cached.'))
    }

    // Handle intercepted offline POST/PUT/PATCH/DELETE requests
    if (error?.isQueuedWrite && config) {
      return {
        data: { queued: true, message: 'App is offline. Request queued for synchronization.' },
        status: 202,
        statusText: 'Accepted (Queued)',
        headers: {},
        config,
      }
    }

    if (error?.response?.status === 401 && !config?.url?.includes('/auth/login')) {
      useAuthStore.getState()?.logout()
      localStorage.removeItem('token')
      localStorage.removeItem('user')

      const publicPaths = ['/', '/login', '/register', '/verify-otp', '/forgot-password', '/reset-password']
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : ''
      const isPublicPath =
        publicPaths.includes(currentPath) ||
        currentPath.startsWith('/reset-password') ||
        currentPath.startsWith('/verify-otp')

      // Never force-redirect to /login when user is on the landing page or any public route
      if (typeof window !== 'undefined' && !isPublicPath) {
        window.location.href = '/login'
      }
    }

    return Promise.reject(error)
  }
)

export default api

