import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  Eye,
  RotateCcw,
  Download,
  FileText,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import adminPaymentService from '@/services/adminPaymentService';
import {
  formatINR,
  formatDate,
  formatDateTime,
  getStatusMeta,
  extractApiError,
  extractListAndPagination,
  parseFilenameFromHeader,
  triggerBlobDownload,
  emitPaymentNotification,
} from '@/utils/paymentUtils';

export default function AdminAllPayments() {
  const [payments, setPayments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [plans, setPlans] = useState([]);

  // Details & PDF Downloads
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState('');
  const [downloadErr, setDownloadErr] = useState('');

  // Refund Modal
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundSpeed, setRefundSpeed] = useState('normal');
  const [refundConfirmed, setRefundConfirmed] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [refundMsg, setRefundMsg] = useState('');

  useEffect(() => {
    adminPaymentService
      .getPlans({ include_inactive: true })
      .then((res) => {
        const { items } = extractListAndPagination(res.data, ['plans', 'subscription_plans']);
        setPlans(items);
      })
      .catch(() => {});
  }, []);

  const fetchAllPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminPaymentService.getAllPayments({
        page,
        limit: 20,
        status: statusFilter || undefined,
        plan_id: planFilter || undefined,
        search: search.trim() || undefined,
        payment_type: paymentTypeFilter || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      const { items, pagination: pg } = extractListAndPagination(res.data, [
        'payments',
        'transactions',
      ]);
      setPayments(items);
      setPagination(pg);
    } catch (err) {
      setError(await extractApiError(err, 'Failed to fetch payments.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, planFilter, search, paymentTypeFilter, startDate, endDate]);

  useEffect(() => {
    fetchAllPayments();
  }, [fetchAllPayments]);

  const handleOpenDetails = async (row) => {
    setSelectedPayment(row);
    const pid = row.id || row.payment_id;
    if (!pid) return;
    setDetailLoading(true);
    try {
      const res = await adminPaymentService.getPaymentDetails(pid);
      const detail = res.data?.data?.payment || res.data?.data || res.data?.payment || res.data;
      if (detail && typeof detail === 'object') {
        setSelectedPayment((prev) => ({ ...prev, ...detail }));
      }
    } catch {
      // keep row data
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAdminDownloadPdf = async (row, kind) => {
    const pid = row?.id || row?.payment_id;
    if (!pid) return;
    const key = `${pid}_${kind}`;
    setDownloadingKey(key);
    setDownloadErr('');
    try {
      const res =
        kind === 'receipt'
          ? await adminPaymentService.downloadReceiptPdf(pid)
          : await adminPaymentService.downloadInvoicePdf(pid);
      const contentType = res.headers?.['content-type'] || 'application/pdf';
      if (contentType.includes('application/json') && res.data instanceof Blob) {
        const text = await res.data.text();
        const parsed = JSON.parse(text);
        throw new Error(parsed?.message || `Failed to download ${kind}.`);
      }
      const txRef = row.razorpay_payment_id || String(pid).slice(0, 8);
      const fallback =
        kind === 'receipt' ? `HelpIt-Receipt-${txRef}.pdf` : `HelpIt-Invoice-${txRef}.pdf`;
      const filename = parseFilenameFromHeader(res.headers?.['content-disposition'], fallback);
      triggerBlobDownload(res.data, filename, 'application/pdf');
    } catch (err) {
      setDownloadErr(await extractApiError(err, `Failed to download ${kind} PDF.`));
    } finally {
      setDownloadingKey('');
    }
  };

  const handleOpenRefund = (row) => {
    setRefundTarget(row);
    setRefundAmount(String(row.amount || ''));
    setRefundReason('');
    setRefundSpeed('normal');
    setRefundConfirmed(false);
    setRefundMsg('');
  };

  const handleSubmitRefund = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;
    if (!refundConfirmed) {
      setRefundMsg('Error: Administrator confirmation is required before issuing a refund.');
      return;
    }

    const maxAmount = Number(refundTarget.amount || 0);
    const numericAmount = Number(refundAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || (maxAmount > 0 && numericAmount > maxAmount)) {
      setRefundMsg(`Error: Enter a valid refund amount between ₹1 and ${formatINR(maxAmount)}.`);
      return;
    }
    if (!refundReason.trim()) {
      setRefundMsg('Error: Please enter a refund reason.');
      return;
    }

    const pid = refundTarget.id || refundTarget.payment_id;
    setRefunding(true);
    setRefundMsg('');
    try {
      emitPaymentNotification({
        eventType: 'refund_initiated',
        title: 'Refund Initiated',
        message: `Submitting ${formatINR(numericAmount)} refund for payment ${refundTarget.razorpay_payment_id || pid}.`,
        severity: 'info',
        persist: false,
      });

      const res = await adminPaymentService.initiateRefund(pid, {
        amount: numericAmount,
        reason: refundReason.trim(),
        speed: refundSpeed,
      });

      const statusText = res.data?.data?.status || res.data?.status || 'processed';
      setRefundMsg(`Refund submitted (${statusText}).`);

      emitPaymentNotification({
        eventType: 'refund_processed',
        title: 'Refund Processed',
        message: `Refund of ${formatINR(numericAmount)} processed (${statusText}).`,
        severity: 'success',
        persist: false,
      });

      setTimeout(() => {
        setRefundTarget(null);
        fetchAllPayments();
      }, 1200);
    } catch (err) {
      setRefundMsg(`Error: ${await extractApiError(err, 'Failed to process refund.')}`);
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Filters */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/8 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by user name, email, or transaction ID…"
              className="w-full pl-9 pr-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
          >
            <option value="">All Statuses</option>
            <option value="captured">Successful</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>

          <select
            value={paymentTypeFilter}
            onChange={(e) => {
              setPaymentTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
          >
            <option value="">All Payment Types</option>
            <option value="subscription">Subscription</option>
            <option value="one_time_plan">One-Time Plan</option>
            <option value="occasional">Occasional Donation</option>
            <option value="case_specific">Case-Specific Donation</option>
          </select>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchAllPayments}
              disabled={loading}
              className="flex-1 py-2 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
          >
            <option value="">All Plans</option>
            {plans.map((p) => (
              <option key={p.id || p._id} value={p.id || p._id}>
                {p.plan_name || p.name}
              </option>
            ))}
          </select>
          <span className="text-neutral-600 font-medium">Date range:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 bg-white border border-black/10 rounded-lg text-neutral-900 font-mono text-xs outline-none focus:border-[#22171a]"
          />
          <span className="text-neutral-400 font-medium">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 bg-white border border-black/10 rounded-lg text-neutral-900 font-mono text-xs outline-none focus:border-[#22171a]"
          />
          {(search || statusFilter || planFilter || paymentTypeFilter || startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('');
                setPlanFilter('');
                setPaymentTypeFilter('');
                setStartDate('');
                setEndDate('');
                setPage(1);
              }}
              className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-[#22171a] font-medium cursor-pointer transition-colors"
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {downloadErr && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center justify-between">
          <span>{downloadErr}</span>
          <button type="button" onClick={() => setDownloadErr('')} className="cursor-pointer">
            ×
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-black/8 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-[#22171a] animate-spin mx-auto" />
            <p className="text-xs text-neutral-600 font-medium">Loading all payments…</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
            <p className="text-xs text-rose-700">{error}</p>
          </div>
        ) : payments.length === 0 ? (
          <div className="p-12 text-center text-xs text-neutral-500">
            No payment records matched your criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-black/8 text-[11px] font-medium text-neutral-500">
                  <th className="py-3 px-4">User name</th>
                  <th className="py-3 px-4">User email</th>
                  <th className="py-3 px-4">Order / Ref ID</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {payments.map((row, idx) => {
                  const pid = row.id || row.payment_id;
                  const userName = row.user_name || row.user?.name || 'User';
                  const userEmail = row.user_email || row.user?.email || '—';
                  const txId = row.razorpay_order_id || row.razorpay_subscription_id || pid || '—';
                  const planName =
                    row.plan_name || row.subscription_plan?.plan_name || row.description || '—';
                  const st = getStatusMeta(row.payment_status || row.status);
                  const canRefund = ['captured', 'paid', 'success', 'succeeded'].includes(st.key);

                  return (
                    <tr key={pid || idx} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3 px-4 font-semibold text-neutral-900 whitespace-nowrap">{userName}</td>
                      <td className="py-3 px-4 text-neutral-600 whitespace-nowrap">{userEmail}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                        {String(txId).length > 18 ? `${String(txId).slice(0, 16)}…` : txId}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatDate(row.payment_date || row.paid_at || row.created_at)}
                      </td>
                      <td className="py-3 px-4 text-neutral-800 font-medium max-w-[160px] truncate">{planName}</td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#22171a] whitespace-nowrap">
                        {formatINR(row.amount, row.currency)}
                      </td>
                      <td className="py-3 px-4 uppercase text-[11px] font-medium text-neutral-600">
                        {row.method || row.payment_method || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${st.className}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 capitalize text-neutral-600 font-medium whitespace-nowrap">
                        {String(row.payment_type || row.donation_type || '—').replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenDetails(row)}
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#22171a]" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            disabled={!pid || downloadingKey === `${pid}_receipt`}
                            onClick={() => handleAdminDownloadPdf(row, 'receipt')}
                            className="px-2 py-1.5 rounded-lg bg-[#22171a]/10 hover:bg-[#22171a]/20 text-[#22171a] text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                            title="Download Receipt PDF"
                          >
                            {downloadingKey === `${pid}_receipt` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={!pid || downloadingKey === `${pid}_invoice`}
                            onClick={() => handleAdminDownloadPdf(row, 'invoice')}
                            className="px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                            title="Download Invoice PDF"
                          >
                            {downloadingKey === `${pid}_invoice` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileText className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {canRefund && (
                            <button
                              type="button"
                              onClick={() => handleOpenRefund(row)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Refund</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && payments.length > 0 && (
          <div className="px-5 py-3.5 bg-neutral-50 border-t border-black/8 flex items-center justify-between text-xs text-neutral-600">
            <span className="font-mono tabular-nums">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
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

      {/* Payment Details Modal */}
      {selectedPayment && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedPayment(null)}
        >
          <div
            className="bg-white border border-black/8 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 text-neutral-900 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <h3 className="text-base font-semibold text-neutral-900">Payment Record Details</h3>
              <button
                type="button"
                onClick={() => setSelectedPayment(null)}
                className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {detailLoading && (
              <p className="text-xs text-[#22171a] font-medium flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Refreshing details…
              </p>
            )}
            <div className="space-y-2 text-xs">
              {[
                ['Payment ID', selectedPayment.id || selectedPayment.payment_id],
                ['User', selectedPayment.user_name || selectedPayment.user?.name],
                ['Email', selectedPayment.user_email || selectedPayment.user?.email],
                ['Amount', formatINR(selectedPayment.amount, selectedPayment.currency)],
                ['Status', getStatusMeta(selectedPayment.payment_status || selectedPayment.status).label],
                ['Order ID', selectedPayment.razorpay_order_id],
                ['Subscription ID', selectedPayment.razorpay_subscription_id],
                ['Method', selectedPayment.method || selectedPayment.payment_method],
                ['Type', selectedPayment.payment_type || selectedPayment.donation_type],
                ['Date', formatDateTime(selectedPayment.payment_date || selectedPayment.paid_at || selectedPayment.created_at)],
              ]
                .filter(([, v]) => Boolean(v))
                .map(([label, val]) => (
                  <div key={label} className="flex justify-between gap-4 py-1.5 border-b border-black/8">
                    <span className="text-neutral-600 font-medium">{label}</span>
                    <span className="font-mono tabular-nums font-semibold text-neutral-900 text-right break-all">{val}</span>
                  </div>
                ))}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={downloadingKey === `${selectedPayment.id || selectedPayment.payment_id}_receipt`}
                onClick={() => handleAdminDownloadPdf(selectedPayment, 'receipt')}
                className="flex-1 py-2.5 px-3 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Receipt PDF</span>
              </button>
              <button
                type="button"
                disabled={downloadingKey === `${selectedPayment.id || selectedPayment.payment_id}_invoice`}
                onClick={() => handleAdminDownloadPdf(selectedPayment, 'invoice')}
                className="flex-1 py-2.5 px-3 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <FileText className="w-4 h-4" />
                <span>Invoice PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Confirmation Modal */}
      {refundTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !refunding && setRefundTarget(null)}
        >
          <div
            className="bg-white border border-black/8 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 text-neutral-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <h3 className="text-base font-semibold text-rose-700 flex items-center gap-2">
                <RotateCcw className="w-4 h-4" />
                <span>Initiate Refund</span>
              </h3>
              <button
                type="button"
                onClick={() => !refunding && setRefundTarget(null)}
                className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-neutral-50 border border-black/8 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-neutral-500">Payment Ref</span>
                <span className="font-mono tabular-nums font-medium text-neutral-900">
                  {refundTarget.razorpay_order_id || refundTarget.id}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Original Amount</span>
                <span className="font-mono tabular-nums font-semibold text-[#22171a]">
                  {formatINR(refundTarget.amount, refundTarget.currency)}
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmitRefund} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Refund amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min={1}
                  max={Number(refundTarget.amount || undefined)}
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-900 font-mono tabular-nums outline-none focus:border-[#22171a]"
                />
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Refund speed</label>
                <select
                  value={refundSpeed}
                  onChange={(e) => setRefundSpeed(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                >
                  <option value="normal">Normal (5–7 working days)</option>
                  <option value="optimum">Optimum (Instant if eligible)</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Refund reason *</label>
                <textarea
                  rows={2}
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g. Duplicate charge refund"
                  className="w-full px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                />
              </div>

              <label className="flex items-center gap-2 font-medium text-neutral-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={refundConfirmed}
                  onChange={(e) => setRefundConfirmed(e.target.checked)}
                  className="w-4 h-4 accent-rose-600 rounded"
                />
                <span>I confirm this refund action as Administrator</span>
              </label>

              {refundMsg && (
                <p
                  className={`p-2.5 rounded-lg font-medium border ${
                    !refundMsg.startsWith('Error:')
                      ? 'bg-[#22171a]/10 border-[#22171a]/20 text-[#22171a]'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {refundMsg}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={refunding}
                  onClick={() => setRefundTarget(null)}
                  className="flex-1 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-700 font-medium cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={refunding || !refundConfirmed}
                  className="flex-1 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                >
                  {refunding ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{refunding ? 'Processing…' : 'Confirm Refund'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
