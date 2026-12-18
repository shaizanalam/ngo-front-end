import React, { useState, useEffect, useCallback } from 'react';
import {
  Webhook,
  Mail,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import adminPaymentService from '@/services/adminPaymentService';
import {
  formatDateTime,
  getStatusMeta,
  extractApiError,
  extractListAndPagination,
} from '@/utils/paymentUtils';

export function AdminWebhookLogs() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [processingStatus, setProcessingStatus] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminPaymentService.getWebhookLogs({
        page,
        limit: 25,
        processing_status: processingStatus || undefined,
        event_type: eventTypeFilter || undefined,
      });
      const { items, pagination: pg } = extractListAndPagination(res.data, [
        'webhooks',
        'logs',
        'events',
      ]);
      setLogs(items);
      setPagination(pg);
    } catch (err) {
      setError(await extractApiError(err, 'Failed to load webhook logs.'));
    } finally {
      setLoading(false);
    }
  }, [page, processingStatus, eventTypeFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
            <Webhook className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
            <span>Webhook Monitoring</span>
          </h3>
          <p className="text-xs text-neutral-500">
            Incoming gateway events, processing outcomes, and error diagnostics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={eventTypeFilter}
            onChange={(e) => {
              setEventTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
          >
            <option value="">All Event Types</option>
            <option value="payment.captured">payment.captured</option>
            <option value="payment.failed">payment.failed</option>
            <option value="subscription.charged">subscription.charged</option>
            <option value="subscription.cancelled">subscription.cancelled</option>
            <option value="refund.processed">refund.processed</option>
          </select>
          <select
            value={processingStatus}
            onChange={(e) => {
              setProcessingStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
          >
            <option value="">All Processing Statuses</option>
            <option value="processed">Processed</option>
            <option value="failed">Failed</option>
            <option value="pending">Pending</option>
          </select>
          <button
            type="button"
            onClick={fetchLogs}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-black/8 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-[#22171a] animate-spin mx-auto" />
            <p className="text-xs text-neutral-600 font-medium">Loading webhook logs…</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
            <p className="text-xs text-rose-700">{error}</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-xs text-neutral-500">No webhook events logged yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-black/8 text-[11px] font-medium text-neutral-500">
                  <th className="py-3 px-4">Event ID</th>
                  <th className="py-3 px-4">Event type</th>
                  <th className="py-3 px-4">Payment / Subscription ID</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Event date</th>
                  <th className="py-3 px-4">Error info</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {logs.map((w, idx) => {
                  const st = getStatusMeta(w.processing_status || w.status);
                  const entityId =
                    w.razorpay_payment_id ||
                    w.razorpay_subscription_id ||
                    w.payment_id ||
                    w.subscription_id ||
                    '—';
                  return (
                    <tr key={w.id || w.event_id || idx} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-800 whitespace-nowrap">
                        {w.event_id || w.razorpay_event_id || w.id || '—'}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#22171a] whitespace-nowrap">
                        {w.event_type || w.event || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {entityId}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${st.className}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatDateTime(w.received_at || w.processed_at || w.created_at)}
                      </td>
                      <td className="py-3 px-4 text-rose-700 max-w-xs truncate">
                        {w.error_message || w.error || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && logs.length > 0 && (
          <div className="px-5 py-3.5 bg-neutral-50 border-t border-black/8 flex items-center justify-between text-xs text-neutral-600">
            <span className="font-mono tabular-nums">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg bg-white border border-black/10 text-neutral-700 font-medium disabled:opacity-40 flex items-center gap-1 cursor-pointer hover:bg-neutral-100 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg bg-white border border-black/10 text-neutral-700 font-medium disabled:opacity-40 flex items-center gap-1 cursor-pointer hover:bg-neutral-100 transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminEmailNotificationLogs() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminPaymentService.getNotificationLogs({
        page,
        limit: 25,
        status: statusFilter || undefined,
      });
      const { items, pagination: pg } = extractListAndPagination(res.data, [
        'notifications',
        'logs',
        'emails',
      ]);
      setLogs(items);
      setPagination(pg);
    } catch (err) {
      setError(await extractApiError(err, 'Failed to load email notification logs.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
            <span>Payment Email Delivery Monitoring</span>
          </h3>
          <p className="text-xs text-neutral-500">
            Backend-triggered payment receipts, renewal reminders, and refund email statuses
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
          >
            <option value="">All Delivery Statuses</option>
            <option value="sent">Sent</option>
            <option value="delivered">Delivered</option>
            <option value="failed">Failed</option>
            <option value="pending">Pending</option>
          </select>
          <button
            type="button"
            onClick={fetchLogs}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-black/8 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-[#22171a] animate-spin mx-auto" />
            <p className="text-xs text-neutral-600 font-medium">Loading email delivery logs…</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
            <p className="text-xs text-rose-700">{error}</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-xs text-neutral-500">
            No payment email delivery logs found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-black/8 text-[11px] font-medium text-neutral-500">
                  <th className="py-3 px-4">Recipient email</th>
                  <th className="py-3 px-4">Notification type</th>
                  <th className="py-3 px-4">Related transaction</th>
                  <th className="py-3 px-4">Delivery status</th>
                  <th className="py-3 px-4">Sent date</th>
                  <th className="py-3 px-4">Error details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {logs.map((n, idx) => {
                  const st = getStatusMeta(n.delivery_status || n.status);
                  const txRef =
                    n.related_transaction_id ||
                    n.payment_id ||
                    n.razorpay_payment_id ||
                    n.subscription_id ||
                    '—';
                  return (
                    <tr key={n.id || idx} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3 px-4 font-medium text-neutral-900 whitespace-nowrap">
                        {n.recipient_email || n.email || n.to || '—'}
                      </td>
                      <td className="py-3 px-4 text-[#22171a] font-medium whitespace-nowrap capitalize">
                        {String(n.notification_type || n.type || '—').replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {txRef}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${st.className}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatDateTime(n.sent_at || n.created_at)}
                      </td>
                      <td className="py-3 px-4 text-rose-700 max-w-xs truncate">
                        {n.error_message || n.error || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && logs.length > 0 && (
          <div className="px-5 py-3.5 bg-neutral-50 border-t border-black/8 flex items-center justify-between text-xs text-neutral-600">
            <span className="font-mono tabular-nums">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} logs)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg bg-white border border-black/10 text-neutral-700 font-medium disabled:opacity-40 flex items-center gap-1 cursor-pointer hover:bg-neutral-100 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg bg-white border border-black/10 text-neutral-700 font-medium disabled:opacity-40 flex items-center gap-1 cursor-pointer hover:bg-neutral-100 transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
