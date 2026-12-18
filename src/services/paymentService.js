/**
 * paymentService.js — User Order Payments, Donations & PDF Receipts/Invoices
 * Base prefix via axiosInstance: /api + /v1/payments/... & /v1/donations/...
 */
import api from '@/config/axiosInstance';
import { removeUndefined } from '@/services/api';

const NO_OFFLINE_QUEUE = { headers: { 'x-skip-offline-queue': 'true' } };

export const paymentService = {
  /** POST /api/v1/payments/create */
  createPaymentOrder: ({ subscription_plan_id, amount, payment_type = 'one_time_plan' }) =>
    api.post(
      '/v1/payments/create',
      removeUndefined({
        subscription_plan_id,
        amount: amount !== undefined && amount !== '' ? Number(amount) : undefined,
        payment_type,
      }),
      NO_OFFLINE_QUEUE
    ),

  /** POST /api/v1/payments/verify */
  verifyPaymentOrder: ({
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  }) =>
    api.post(
      '/v1/payments/verify',
      {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      },
      NO_OFFLINE_QUEUE
    ),

  /** GET /api/v1/payments/my-payments?page=1&limit=20&status=... */
  getMyPayments: (params = {}) =>
    api.get('/v1/payments/my-payments', {
      params: removeUndefined({
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        status: params.status,
        search: params.search,
        payment_type: params.payment_type,
        start_date: params.start_date,
        end_date: params.end_date,
      }),
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/payments/:paymentId */
  getPaymentDetails: (paymentId) =>
    api.get(`/v1/payments/${paymentId}`, {
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/payments/:paymentId/receipt (binary PDF) */
  downloadReceiptPdf: (paymentId) =>
    api.get(`/v1/payments/${paymentId}/receipt`, {
      responseType: 'blob',
      headers: { 'x-skip-cache': 'true' },
    }),

  /** GET /api/v1/payments/:paymentId/invoice (binary PDF) */
  downloadInvoicePdf: (paymentId) =>
    api.get(`/v1/payments/${paymentId}/invoice`, {
      responseType: 'blob',
      headers: { 'x-skip-cache': 'true' },
    }),

  /** POST /api/v1/donations/create-order */
  createDonationOrder: ({ amount, donation_type = 'occasional', requestId }) =>
    api.post(
      '/v1/donations/create-order',
      removeUndefined({
        amount: Number(amount),
        donation_type,
        requestId,
      }),
      NO_OFFLINE_QUEUE
    ),

  /** POST /api/v1/donations/verify */
  verifyDonationPayment: ({
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  }) =>
    api.post(
      '/v1/donations/verify',
      {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      },
      NO_OFFLINE_QUEUE
    ),
};

export default paymentService;
