/**
 * razorpayService.js — Razorpay Checkout SDK Loader & Payment Launcher
 *
 * Security notes:
 * - Only uses public Razorpay Key ID (from backend create response or VITE_RAZORPAY_KEY_ID).
 * - NEVER stores or uses Razorpay Key Secret or webhook secret on the frontend.
 * - NEVER marks a payment successful on frontend callback alone; caller must invoke
 *   backend verification API and rely on backend/webhook state.
 */

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptPromise = null;

/**
 * Dynamically loads the official Razorpay Checkout script once.
 * @returns {Promise<boolean>}
 */
export const loadRazorpayCheckout = () => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout is only available in browser environments.'));
  }

  if (window.Razorpay) {
    return Promise.resolve(true);
  }

  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => {
        scriptPromise = null;
        reject(new Error('Failed to load Razorpay Checkout script.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout. Please check your internet connection.'));
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
};

/**
 * Resolves the public Razorpay Key ID from backend checkout payload or public env var.
 */
export const resolveRazorpayPublicKey = (checkoutData = {}) => {
  return (
    checkoutData.key_id ||
    checkoutData.key ||
    checkoutData.razorpay_key_id ||
    checkoutData.razorpayKeyId ||
    import.meta.env.VITE_RAZORPAY_KEY_ID ||
    ''
  );
};

/**
 * Opens the Razorpay Checkout modal for either a subscription or an order.
 * Resolves ONLY with the raw Razorpay gateway response (which MUST be verified by backend).
 * Rejects on script error, missing key, payment failure, or user dismissal.
 */
export const openRazorpayCheckout = async ({
  key,
  subscriptionId,
  orderId,
  amount, // in paise if provided by order
  currency = 'INR',
  name = 'Help-It NGO · RescuePulse',
  description = 'Support Stray Animal Rescue & Care',
  prefill = {},
  notes = {},
  themeColor = '#005F54',
}) => {
  await loadRazorpayCheckout();

  if (!window.Razorpay) {
    throw new Error('Razorpay SDK failed to initialize.');
  }

  const publicKey = key || import.meta.env.VITE_RAZORPAY_KEY_ID;
  if (!publicKey) {
    throw new Error(
      'Razorpay public Key ID is missing from the backend response and VITE_RAZORPAY_KEY_ID.'
    );
  }

  if (!subscriptionId && !orderId) {
    throw new Error('Missing Razorpay subscription_id or order_id to start checkout.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const options = {
      key: publicKey,
      name,
      description,
      currency,
      prefill: {
        name: prefill.name || '',
        email: prefill.email || '',
        contact: prefill.contact || '',
      },
      notes,
      theme: {
        color: themeColor,
      },
      handler: (response) => {
        if (settled) return;
        settled = true;
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          const cancelErr = new Error('Payment checkout was cancelled before completion.');
          cancelErr.isCancelled = true;
          reject(cancelErr);
        },
        escape: true,
        backdropclose: false,
      },
    };

    if (subscriptionId) {
      options.subscription_id = subscriptionId;
    } else if (orderId) {
      options.order_id = orderId;
      if (amount) {
        options.amount = amount;
      }
    }

    const rzp = new window.Razorpay(options);

    rzp.on('payment.failed', (failureResponse) => {
      if (settled) return;
      settled = true;
      const errMeta = failureResponse?.error || {};
      const failErr = new Error(
        errMeta.description || errMeta.reason || 'Payment failed at Razorpay gateway.'
      );
      failErr.isPaymentFailed = true;
      failErr.razorpayError = errMeta;
      reject(failErr);
    });

    rzp.open();
  });
};

export default {
  loadRazorpayCheckout,
  resolveRazorpayPublicKey,
  openRazorpayCheckout,
};
