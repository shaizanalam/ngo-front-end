/**
 * sosService.js — RescuePulse
 * SOS Alert API calls.
 */
import apiClient from './apiClient';

/**
 * Fetch all SOS alerts (admin/volunteer view).
 * @param {{ status?: string, page?: number, limit?: number }} params
 * @returns {{ alerts: Array, total: number, page: number }}
 */
export const getAlerts = async (params = {}) => {
  const { data } = await apiClient.get('/sos', { params });
  return data;
};

/**
 * Fetch a single SOS alert by id.
 * @param {string} id
 */
export const getAlertById = async (id) => {
  const { data } = await apiClient.get(`/sos/${id}`);
  return data.alert ?? data;
};

/**
 * Create a new SOS alert (any authenticated user).
 * @param {{ title: string, description: string, location: string, animalType?: string, urgency?: string }} payload
 */
export const createAlert = async (payload) => {
  const { data } = await apiClient.post('/sos', payload);
  return data.alert ?? data;
};

/**
 * Update an existing SOS alert (admin/volunteer).
 * @param {string} id
 * @param {Partial<Object>} payload
 */
export const updateAlert = async (id, payload) => {
  const { data } = await apiClient.patch(`/sos/${id}`, payload);
  return data.alert ?? data;
};

/**
 * Close / resolve an alert (admin/volunteer).
 * @param {string} id
 */
export const resolveAlert = async (id) => {
  const { data } = await apiClient.patch(`/sos/${id}/resolve`);
  return data;
};

/**
 * Delete an alert (admin only).
 * @param {string} id
 */
export const deleteAlert = async (id) => {
  await apiClient.delete(`/sos/${id}`);
};

