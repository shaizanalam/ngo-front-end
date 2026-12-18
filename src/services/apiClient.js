/**
 * apiClient.js — Legacy Compatibility Layer
 * Re-exports the production-grade Axios instance from @/config/axiosInstance
 */

import api from '@/config/axiosInstance'
import { API_BASE_URL, API_ORIGIN, SOCKET_URL } from '@/config/apiConfig'

export { api, API_BASE_URL, API_ORIGIN, SOCKET_URL }
export const BASE_URL = API_BASE_URL

export default api
