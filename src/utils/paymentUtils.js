/**
 * paymentUtils.js — Shared formatting, error parsing, blob download,
 * status badge mapping, and notification event helpers for Razorpay & Subscriptions.
 */

export const formatINR = (amount, currency = 'INR') => {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  if (String(currency).toUpperCase() !== 'INR') {
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: String(currency).toUpperCase(),
        maximumFractionDigits: 2,
      }).format(num);
    } catch {
      return `${currency} ${num.toLocaleString('en-IN')}`;
    }
  }
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatPlanDuration = (duration, unit = 'month') => {
  const count = Number(duration || 1);
  const cleanUnit = String(unit || 'month').toLowerCase();
  if (cleanUnit === 'month' || cleanUnit === 'monthly') {
    if (count === 1) return 'Monthly Plan · 1 Month';
    if (count === 12) return 'Yearly Plan · 12 Months';
    return `${count} Months Plan`;
  }
  if (cleanUnit === 'year' || cleanUnit === 'yearly') {
    return count === 1 ? 'Yearly Plan · 12 Months' : `${count} Years Plan`;
  }
  const label = count === 1 ? cleanUnit : `${cleanUnit}s`;
  return `${count} ${label.charAt(0).toUpperCase() + label.slice(1)}`;
};

/**
 * Normalizes backend status strings to human-friendly labels & Tailwind badge styles.
 * Supports both light (user) and dark (admin) themes.
 */
export const getStatusMeta = (status, theme = 'light') => {
  const normalized = String(status || '').trim().toLowerCase();

  const lightStyles = {
    active: 'bg-[#005F54]/10 text-[#005F54] border-[#005F54]/25',
    captured: 'bg-[#005F54]/10 text-[#005F54] border-[#005F54]/25',
    paid: 'bg-[#005F54]/10 text-[#005F54] border-[#005F54]/25',
    success: 'bg-[#005F54]/10 text-[#005F54] border-[#005F54]/25',
    succeeded: 'bg-[#005F54]/10 text-[#005F54] border-[#005F54]/25',
    verified: 'bg-[#005F54]/10 text-[#005F54] border-[#005F54]/25',
    processed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    sent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    completed: 'bg-sky-50 text-sky-700 border-sky-200',
    pending: 'bg-amber-50 text-amber-800 border-amber-200',
    created: 'bg-amber-50 text-amber-800 border-amber-200',
    authenticated: 'bg-amber-50 text-amber-800 border-amber-200',
    initiated: 'bg-amber-50 text-amber-800 border-amber-200',
    halted: 'bg-orange-50 text-orange-800 border-orange-200',
    failed: 'bg-rose-50 text-rose-700 border-rose-200',
    cancelled: 'bg-slate-100 text-slate-700 border-slate-200',
    canceled: 'bg-slate-100 text-slate-700 border-slate-200',
    expired: 'bg-slate-100 text-slate-600 border-slate-200',
    refunded: 'bg-purple-50 text-purple-700 border-purple-200',
    partially_refunded: 'bg-purple-50 text-purple-700 border-purple-200',
  };

  const darkStyles = {
    active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    captured: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    paid: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    success: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    succeeded: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    verified: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    processed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    sent: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    delivered: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    completed: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    created: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    authenticated: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    initiated: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    halted: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    failed: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    cancelled: 'bg-slate-700/60 text-slate-300 border-slate-600',
    canceled: 'bg-slate-700/60 text-slate-300 border-slate-600',
    expired: 'bg-slate-800 text-slate-400 border-slate-700',
    refunded: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    partially_refunded: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  };

  const labelMap = {
    active: 'Active',
    captured: 'Successful',
    paid: 'Paid',
    success: 'Successful',
    succeeded: 'Succeeded',
    verified: 'Verified',
    processed: 'Processed',
    sent: 'Sent',
    delivered: 'Delivered',
    completed: 'Completed',
    pending: 'Pending',
    created: 'Created',
    authenticated: 'Authenticated',
    initiated: 'Initiated',
    halted: 'Halted',
    failed: 'Failed',
    cancelled: 'Cancelled',
    canceled: 'Cancelled',
    expired: 'Expired',
    refunded: 'Refunded',
    partially_refunded: 'Partially Refunded',
  };

  const palette = theme === 'dark' ? darkStyles : lightStyles;
  const fallback =
    theme === 'dark'
      ? 'bg-slate-800 text-slate-300 border-slate-700'
      : 'bg-[#F5EFE0] text-[#204B46] border-[#E6DFC8]';

  return {
    key: normalized,
    label: labelMap[normalized] || (status ? String(status).replace(/_/g, ' ') : 'Unknown'),
    className: palette[normalized] || fallback,
  };
};

/**
 * Extracts a readable error message from Axios error responses, including Blob JSON errors.
 */
export const extractApiError = async (err, fallback = 'Something went wrong. Please try again.') => {
  if (!err) return fallback;

  const data = err.response?.data;
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      if (parsed?.message) return parsed.message;
    } catch {
      // ignore non-json blob
    }
  }

  if (data?.message) return data.message;
  if (data?.error && typeof data.error === 'string') return data.error;

  if (data?.errors && typeof data.errors === 'object') {
    const firstErr = Object.values(data.errors)
      .map((val) => (Array.isArray(val?._errors) ? val._errors[0] : typeof val === 'string' ? val : null))
      .find(Boolean);
    if (firstErr) return firstErr;
  }

  if (err.response?.status === 401) {
    return 'Your session has expired. Please log in again.';
  }
  if (err.response?.status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (err.code === 'ERR_NETWORK' || err.message === 'Network Error') {
    return 'Unable to reach the server. Please check your connection and try again.';
  }

  return err.message || fallback;
};

/**
 * Normalizes paginated list payloads across backend response shapes.
 */
export const extractListAndPagination = (payload, listKeys = []) => {
  const root = payload?.data ?? payload ?? {};
  let items = [];

  if (Array.isArray(root)) {
    items = root;
  } else {
    const candidateKeys = [...listKeys, 'items', 'rows', 'records', 'results', 'data'];
    for (const key of candidateKeys) {
      if (Array.isArray(root?.[key])) {
        items = root[key];
        break;
      }
    }
  }

  const p = root?.pagination || payload?.pagination || root?.meta || {};
  const page = Number(p.page ?? p.current_page ?? p.currentPage ?? root?.page ?? 1) || 1;
  const limit = Number(p.limit ?? p.perPage ?? root?.limit ?? 20) || 20;
  const total = Number(p.total ?? p.total_records ?? p.totalItems ?? p.count ?? root?.total ?? items.length) || 0;
  const totalPages =
    Number(p.totalPages ?? p.total_pages ?? root?.totalPages) ||
    Math.max(1, Math.ceil(total / Math.max(1, limit)));

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
};

export const parseFilenameFromHeader = (contentDisposition, fallbackName) => {
  if (!contentDisposition || typeof contentDisposition !== 'string') return fallbackName;
  const utfMatch = contentDisposition.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].replace(/["']/g, '').trim());
    } catch {
      return utfMatch[1].replace(/["']/g, '').trim();
    }
  }
  const plainMatch = contentDisposition.match(/filename="?([^";\n]+)"?/i);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }
  return fallbackName;
};

export const triggerBlobDownload = (blobData, filename, mimeType) => {
  const blob =
    blobData instanceof Blob
      ? blobData
      : new Blob([blobData], { type: mimeType || 'application/octet-stream' });

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

/**
 * Emits a global payment/subscription notification to App.jsx's toast system
 * and optionally persists to the notification center in localStorage.
 */
export const emitPaymentNotification = ({
  eventType,
  title,
  message,
  severity = 'info', // 'success' | 'error' | 'warning' | 'info'
  persist = true,
  meta = {},
}) => {
  if (typeof window === 'undefined') return;

  const item = {
    id: `pay-notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: eventType || 'payment_event',
    title,
    description: message,
    message,
    severity,
    read: false,
    timestamp: new Date().toISOString(),
    ...meta,
  };

  if (persist) {
    try {
      const stored = JSON.parse(localStorage.getItem('helpit_user_notifications') || '[]');
      localStorage.setItem('helpit_user_notifications', JSON.stringify([item, ...stored].slice(0, 40)));
      window.dispatchEvent(new CustomEvent('helpit:notification-updated'));
    } catch {
      // ignore storage quota errors
    }
  }

  window.dispatchEvent(new CustomEvent('helpit:payment-toast', { detail: item }));
};
