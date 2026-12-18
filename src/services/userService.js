/**
 * userService.js — RescuePulse
 * User profile API calls.
 */
import apiClient from './apiClient';

/**
 * Fetch the currently authenticated user's profile.
 * @returns {Object} user
 */
export const getMyProfile = async () => {
  const { data } = await apiClient.get('/users/me');
  return data.user ?? data;
};

/**
 * Update the current user's profile fields.
 * @param {Partial<{ name: string, email: string, avatar: string }>} payload
 * @returns {Object} updated user
 */
export const updateMyProfile = async (payload) => {
  const { data } = await apiClient.patch('/users/me', payload);
  return data.user ?? data;
};

