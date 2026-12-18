/**
 * apiConfig.js — Production-Grade URL Configuration
 *
 * Normalizes API Base URLs across environments:
 *   - Trims trailing slashes
 *   - Auto-resolves VITE_API_BASE_URL or REACT_APP_API_BASE_URL
 *   - In development with local backend (localhost/127.0.0.1), uses '/api'
 *     to leverage Vite's proxy, bypassing browser self-signed SSL & CORS blocks
 *   - Computes API_ORIGIN for asset resolution and WebSockets
 */

const trimTrailingSlash = (value) => value.replace(/\/+$/, '')

const normalizeApiBaseUrl = (value) => {
  const trimmedValue = value?.trim()
  return trimmedValue ? trimTrailingSlash(trimmedValue) : ''
}

const resolveBaseUrl = () => {
  const envVal = normalizeApiBaseUrl(
    import.meta.env.REACT_APP_API_BASE_URL || import.meta.env.VITE_API_BASE_URL
  )

  // In development, if pointing to local backend, use '/api' to leverage Vite's proxy
  if (
    typeof window !== 'undefined' &&
    (envVal.includes('localhost:3000') ||
      envVal.includes('localhost:4000') ||
      envVal.includes('127.0.0.1'))
  ) {
    return '/api'
  }

  return envVal || '/api'
}

const API_BASE_URL = resolveBaseUrl()

export const API_ORIGIN = (() => {
  if (!API_BASE_URL || API_BASE_URL.startsWith('/')) {
    return typeof window !== 'undefined' ? window.location.origin : ''
  }

  try {
    return new URL(API_BASE_URL).origin
  } catch {
    return API_BASE_URL
  }
})()

export const SOCKET_URL = (() => {
  const envSocket = import.meta.env.VITE_SOCKET_URL
  if (envSocket) return trimTrailingSlash(envSocket)

  // In local browser dev, default to localhost:3000 where backend lives
  if (typeof window !== 'undefined') {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return 'http://localhost:3000'
    }
    return window.location.origin
  }

  return 'http://localhost:3000'
})()

export { API_BASE_URL }

export default API_BASE_URL

