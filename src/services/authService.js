/**
 * authService.js — RescuePulse
 *
 * All authentication API calls, matched exactly to the backend controllers.
 *
 * Key differences from generic patterns:
 *   - Login body uses `identifier` (email OR phone), NOT `email`
 *   - Register body requires `phone` (10 digits), `email` is OPTIONAL
 *   - Register returns { userId } only — no token (OTP must be verified first)
 *   - Refresh token is sent in body as `refreshToken`, not httpOnly cookie alone
 */
import apiClient from './apiClient';

// ─── Login ────────────────────────────────────────────────────────────────────
/**
 * Log in with email/phone + password.
 *
 * @param {string} identifier  Email address OR 10-digit phone number
 * @param {string} password
 * @returns {{ success: boolean, accessToken: string, refreshToken: string, user: object }}
 *
 * Special 403 case: { success: false, requiresVerification: true, userId: string, message: string }
 * → Caller must redirect to /verify-otp?userId=<id>
 */
export const loginApi = async (identifier, password) => {
  const { data } = await apiClient.post('/auth/login', {
    identifier: identifier.trim(),
    password,
  });
  return data;
};

export const requestLoginOtpApi = async (email) => {
  const { data } = await apiClient.post('/v1/users/login-otp/request', {
    email: String(email || '').trim().toLowerCase(),
  });
  return data;
};

export const verifyLoginOtpApi = async (email, otp) => {
  const { data } = await apiClient.post('/v1/users/login-otp/verify', {
    email: String(email || '').trim().toLowerCase(),
    otp: String(otp || '').trim(),
  });
  return data;
};

// ─── Register ─────────────────────────────────────────────────────────────────
/**
 * Register a new user account.
 *
 * @param {{ name: string, phone: string, password: string, email?: string, latitude?: number, longitude?: number }} payload
 * @returns {{ success: boolean, message: string, userId: string }}
 *
 * If email was provided → backend sends OTP → caller redirects to /verify-otp
 * If phone-only → no OTP → caller redirects to /login
 */
export const registerApi = async ({ name, phone, password, email, latitude, longitude }) => {
  const body = {
    name: name.trim(),
    phone: phone.trim(),
    password,
    ...(email ? { email: email.trim().toLowerCase() } : {}),
    ...(latitude !== undefined && longitude !== undefined ? { latitude, longitude } : {}),
  };
  const { data } = await apiClient.post('/auth/register', body);
  return data;
};

// ─── OTP Verification ─────────────────────────────────────────────────────────
/**
 * Verify the 6-digit OTP sent to the user's email after registration.
 *
 * @param {string} userId  UUID from the register response
 * @param {string} otp     6-digit string
 * @returns {{ success: boolean, message: string, user: object }}
 */
export const verifyOtpApi = async (userId, otp) => {
  const { data } = await apiClient.post('/auth/verify-otp', { userId, otp });
  return data;
};

// ─── Resend OTP ───────────────────────────────────────────────────────────────
/**
 * Request a new OTP for the given email (60-second cooldown enforced by backend).
 *
 * @param {string} email
 * @returns {{ success: boolean, message: string }}
 */
export const resendOtpApi = async (email) => {
  const { data } = await apiClient.post('/auth/resend-otp', {
    email: email.trim().toLowerCase(),
  });
  return data;
};

// ─── Logout ───────────────────────────────────────────────────────────────────
/**
 * Invalidate the refresh token on the server (deletes Redis key).
 * Requires a valid access token (sent automatically by the interceptor).
 *
 * @returns {{ success: boolean, message: string }}
 */
export const logoutApi = async () => {
  const { data } = await apiClient.post('/auth/logout');
  return data;
};

// ─── Refresh Token ────────────────────────────────────────────────────────────
/**
 * Exchange the refresh token (sent in request body) for a new access token.
 * This is called automatically by the apiClient interceptor on 401 — rarely
 * needed to call directly.
 *
 * @param {string} refreshToken
 * @returns {{ success: boolean, accessToken: string }}
 */
export const refreshTokenApi = async (refreshToken) => {
  const { data } = await apiClient.post('/auth/refresh', { refreshToken });
  return data;
};
