/**
 * adminPaymentService.js — Admin Razorpay Payment, Plan, Refund, Webhook & Notification APIs
 * All endpoints require Admin Bearer token (enforced by backend + ProtectedRoute).
 */
import api from '@/config/axiosInstance';
import { removeUndefined } from '@/services/api';

const NO_OFFLINE_QUEUE = { headers: { 'x-skip-offline-queue': 'true' } };

export const adminPaymentService = {
  /** GET /api/v1/admin/payments/statistics */
  getPaymentStatistics: (params = {}) =>
    api.get('/v1/admin/payments/statistics', {
      params: removeUndefined({
        start_date: params.start_date,
        end_date: params.end_date,
      }),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/subscriptions/plans (also used by admin plan list, with optional include_inactive) */
  getPlans: (params = {}) =>
    api.get('/v1/subscriptions/plans', {
      params: removeUndefined(params),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** POST /api/v1/admin/subscription-plans */
  createSubscriptionPlan: (payload) =>
    api.post('/v1/admin/subscription-plans', payload, NO_OFFLINE_QUEUE),

  /** PUT /api/v1/admin/subscription-plans/:planId */
  updateSubscriptionPlan: (planId, payload) =>
    api.put(`/v1/admin/subscription-plans/${planId}`, payload, NO_OFFLINE_QUEUE),

  /** GET /api/v1/admin/payments */
  getAllPayments: (params = {}) =>
    api.get('/v1/admin/payments', {
      params: removeUndefined({
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        status: params.status,
        plan_id: params.plan_id,
        search: params.search,
        start_date: params.start_date,
        end_date: params.end_date,
        payment_type: params.payment_type,
      }),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/admin/donations */
  getAllDonations: (params = {}) =>
    api.get('/v1/admin/donations', {
      params: removeUndefined({
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        status: params.status,
        donation_type: params.donation_type,
        request_id: params.request_id,
        search: params.search,
        start_date: params.start_date,
        end_date: params.end_date,
      }),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/admin/payments/:paymentId */
  getPaymentDetails: (paymentId) =>
    api.get(`/v1/admin/payments/${paymentId}`, {
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/admin/payments/:paymentId/receipt (binary PDF) */
  downloadReceiptPdf: (paymentId) =>
    api.get(`/v1/admin/payments/${paymentId}/receipt`, {
      responseType: 'blob',
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/admin/payments/:paymentId/invoice (binary PDF) */
  downloadInvoicePdf: (paymentId) =>
    api.get(`/v1/admin/payments/${paymentId}/invoice`, {
      responseType: 'blob',
      headers: { 'x-skip-cache': 'true' },
    }),

  /** POST /api/v1/admin/payments/:paymentId/refund */
  initiateRefund: (paymentId, { amount, reason, speed = 'normal' }) =>
    api.post(
      `/v1/admin/payments/${paymentId}/refund`,
      removeUndefined({
        amount: amount !== undefined && amount !== '' ? Number(amount) : undefined,
        reason: String(reason || '').trim(),
        speed,
      }),
      NO_OFFLINE_QUEUE
    ),

  /** GET /api/v1/admin/subscriptions */
  getAllSubscriptions: (params = {}) =>
    api.get('/v1/admin/subscriptions', {
      params: removeUndefined({
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        status: params.status,
        plan_id: params.plan_id,
        search: params.search,
      }),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/admin/payment-reports */
  exportPaymentReport: (params = {}) =>
    api.get('/v1/admin/payment-reports', {
      params: removeUndefined({
        start_date: params.start_date,
        end_date: params.end_date,
        status: params.status,
      }),
      responseType: 'blob',
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/admin/payment-webhooks */
  getWebhookLogs: (params = {}) =>
    api.get('/v1/admin/payment-webhooks', {
      params: removeUndefined({
        page: params.page ?? 1,
        limit: params.limit ?? 25,
        processing_status: params.processing_status ?? params.status,
        event_type: params.event_type,
      }),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/admin/payment-notifications */
  getNotificationLogs: (params = {}) =>
    api.get('/v1/admin/payment-notifications', {
      params: removeUndefined({
        page: params.page ?? 1,
        limit: params.limit ?? 25,
        status: params.status,
        notification_type: params.notification_type,
      }),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** POST /api/v1/admin/subscriptions/check-lifecycle */
  triggerLifecycleCheck: () =>
    api.post('/v1/admin/subscriptions/check-lifecycle', {}, NO_OFFLINE_QUEUE),
};

export default adminPaymentService;
