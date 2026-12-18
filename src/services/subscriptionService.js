/**
 * subscriptionService.js — User Razorpay Subscription APIs
 * Base prefix via axiosInstance: /api + /v1/subscriptions/...
 */
import api from '@/config/axiosInstance';
import { removeUndefined } from '@/services/api';

const NO_OFFLINE_QUEUE = { headers: { 'x-skip-offline-queue': 'true' } };

export const subscriptionService = {
  /** GET /api/v1/subscriptions/plans */
  getActivePlans: (params = {}) =>
    api.get('/v1/subscriptions/plans', {
      params: removeUndefined(params),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** POST /api/v1/subscriptions/create */
  createSubscription: ({ subscription_plan_id, amount, total_cycles = 12 }) =>
    api.post(
      '/v1/subscriptions/create',
      removeUndefined({
        subscription_plan_id,
        amount: amount !== undefined && amount !== '' ? Number(amount) : undefined,
        total_cycles: Number(total_cycles || 12),
      }),
      NO_OFFLINE_QUEUE
    ),

  /** POST /api/v1/subscriptions/verify */
  verifySubscription: ({
    razorpay_payment_id,
    razorpay_subscription_id,
    razorpay_signature,
  }) =>
    api.post(
      '/v1/subscriptions/verify',
      {
        razorpay_payment_id,
        razorpay_subscription_id,
        razorpay_signature,
      },
      NO_OFFLINE_QUEUE
    ),

  /** GET /api/v1/subscriptions/my-subscription */
  getMySubscription: () =>
    api.get('/v1/subscriptions/my-subscription', {
      headers: { 'x-skip-cache': 'true' },
    }),

  /** POST /api/v1/subscriptions/cancel */
  cancelSubscription: ({
    subscription_id,
    cancel_at_cycle_end = false,
    reason = 'User requested cancellation',
  }) =>
    api.post(
      '/v1/subscriptions/cancel',
      {
        subscription_id,
        cancel_at_cycle_end: Boolean(cancel_at_cycle_end),
        reason: String(reason || 'User requested cancellation').trim(),
      },
      NO_OFFLINE_QUEUE
    ),

  /** POST /api/v1/subscriptions/renew */
  renewSubscription: ({ subscription_plan_id, amount }) =>
    api.post(
      '/v1/subscriptions/renew',
      removeUndefined({
        subscription_plan_id,
        amount: amount !== undefined && amount !== '' ? Number(amount) : undefined,
      }),
      NO_OFFLINE_QUEUE
    ),
};

export default subscriptionService;
