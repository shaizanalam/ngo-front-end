import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Receipt,
  Search,
  Download,
  FileText,
  Eye,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Loader2,
  X,
  CreditCard,
} from 'lucide-react';
import paymentService from '@/services/paymentService';
import { userAPI } from '@/services/api';
import { AppLayout } from '@/components/layout/AppLayout';
import {
  formatINR,
  formatDate,
  formatDateTime,
  getStatusMeta,
  extractApiError,
  parseFilenameFromHeader,
  triggerBlobDownload,
  emitPaymentNotification,
} from '@/utils/paymentUtils';

const getDonationTypeLabel = (rawType) => {
  const key = String(rawType || '').trim().toLowerCase();
  if (key === 'occasional') return 'Occasional Payment';
  if (key === 'case_specific' || key === 'case_donation') return 'Case Specific';
  if (
    key === 'subscription' ||
    key === 'subscription_initial' ||
    key === 'subscription_renewal' ||
    key === 'one_time_plan'
  ) {
    return 'Subscription';
  }
  if (key === 'monthly' || key === 'monthly_donation') return 'Monthly Donation';
  return key ? key.replace(/_/g, ' ') : 'Payment';
};

const normalizeDonationCategory = (rawType) => {
  const key = String(rawType || '').trim().toLowerCase();
  if (key === 'occasional') return 'occasional';
  if (key === 'case_specific' || key === 'case_donation') return 'case_specific';
  if (
    key === 'subscription' ||
    key === 'subscription_initial' ||
    key === 'subscription_renewal' ||
    key === 'one_time_plan'
  ) {
    return 'subscription';
  }
  if (key === 'monthly' || key === 'monthly_donation') return 'monthly';
  return key || 'occasional';
};

export default function MyPaymentsPage() {
  const navigate = useNavigate();

  const [payments, setPayments] = useState([]);
  const [walletOverview, setWalletOverview] = useState({
    lifetime_donated: 0,
    remaining_balance: 0,
    utilized_amount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState(''); // '' | 'occasional' | 'subscription' | 'case_specific' | 'monthly'
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Details Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [selectedPayment, setSelectedPayment] = useState(null);

  // Download State: { [paymentId_type]: boolean }
  const [downloadingKey, setDownloadingKey] = useState('');
  const [downloadError, setDownloadError] = useState('');

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await userAPI.getMyDonations({
        page: 1,
        limit: 100,
        status: statusFilter || undefined,
      });

      const overview = res?.data?.data?.overview;
      const rawDonations = res?.data?.data?.donations || res?.data?.donations || [];
      const normalized = Array.isArray(rawDonations)
        ? rawDonations.map((d) => {
            const rawDonationType = d.donation_type || d.type || 'occasional';
            const category = normalizeDonationCategory(rawDonationType);
            const typeLabel = getDonationTypeLabel(rawDonationType);
            const purpose =
              d.plan_name ||
              (d.case_details?.title
                ? `Case: ${d.case_details.title}`
                : category === 'subscription'
                  ? 'Monthly Care Subscription'
                  : category === 'monthly'
                    ? 'Monthly Relief Pledge'
                    : 'Immediate Recovery Care Fund');

            const amtNum = Number(d.amount || 0);
            const remNum = Number(d.remaining_balance ?? 0);
            return {
              id: d.donation_id || d.id,
              donation_id: d.donation_id || d.id,
              payment_id: d.payment_id || null,
              source: 'donations',
              category,
              donation_type: rawDonationType,
              payment_type: d.payment_type || rawDonationType,
              typeLabel,
              razorpay_order_id: d.razorpay_order_id || d.order_id,
              razorpay_payment_id: d.razorpay_payment_id || null,
              upi_transaction_id:
                d.upi_transaction_id ||
                d.payment_method_details?.upi_transaction_id ||
                d.payment_method_details?.acquirer_rrn ||
                null,
              payment_method_details: d.payment_method_details || null,
              razorpay_subscription_id: d.razorpay_subscription_id || null,
              invoice_id: d.invoice_id || null,
              invoice_number: d.invoice_number || null,
              invoice_date: d.invoice_date || null,
              amount: d.amount,
              remaining_balance: remNum,
              used_amount: Number(d.used_amount ?? Math.max(0, amtNum - remNum)),
              currency: 'INR',
              payment_method: d.payment_method || 'Razorpay',
              payment_status: d.status,
              resolvedStatus: d.status,
              plan_name: purpose,
              case_details: d.case_details || null,
              created_at: d.date || d.created_at,
              payment_date: d.date || d.created_at,
            };
          })
        : [];

      normalized.sort((a, b) => {
        const da = new Date(a.payment_date || a.created_at || 0).getTime();
        const db = new Date(b.payment_date || b.created_at || 0).getTime();
        return db - da;
      });

      if (overview) {
        setWalletOverview({
          lifetime_donated: Number(overview.lifetime_donated || 0),
          remaining_balance: Number(overview.remaining_balance ?? 0),
          utilized_amount: Number(overview.utilized_amount ?? 0),
        });
      }

      setPayments(normalized);
    } catch (err) {
      setError(await extractApiError(err, 'Failed to fetch payment history.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  // Client-side filter across all Donations table records
  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (typeFilter) {
        if (typeFilter === 'subscription') {
          if (p.category !== 'subscription' && p.category !== 'monthly') return false;
        } else if (p.category !== typeFilter) {
          return false;
        }
      }
      if (statusFilter) {
        const st = String(p.resolvedStatus || p.payment_status || p.status || '').toLowerCase();
        if (st !== statusFilter.toLowerCase()) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const haystack = [
          p.id,
          p.payment_id,
          p.razorpay_order_id,
          p.razorpay_payment_id,
          p.upi_transaction_id,
          p.payment_method_details?.vpa,
          p.invoice_number,
          p.razorpay_subscription_id,
          p.plan_name,
          p.case_details?.title,
          p.donation_type,
          p.payment_type,
          p.typeLabel,
          p.payment_method,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (startDate) {
        const dt = new Date(p.payment_date || p.created_at);
        if (!Number.isNaN(dt.getTime()) && dt < new Date(startDate)) return false;
      }
      if (endDate) {
        const dt = new Date(p.payment_date || p.created_at);
        const endBound = new Date(endDate);
        endBound.setHours(23, 59, 59, 999);
        if (!Number.isNaN(dt.getTime()) && dt > endBound) return false;
      }
      return true;
    });
  }, [payments, typeFilter, statusFilter, search, startDate, endDate]);

  const pageSize = 20;
  const totalFilteredPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize));
  const safePage = Math.min(page, totalFilteredPages);
  const visiblePayments = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return filteredPayments.slice(startIdx, startIdx + pageSize);
  }, [filteredPayments, safePage]);

  const handleOpenDetails = async (row) => {
    const linkedPaymentId = row.payment_id;
    setSelectedPayment(row);
    setDetailModalOpen(true);
    setDetailError('');
    if (!linkedPaymentId) return;

    setDetailLoading(true);
    try {
      const res = await paymentService.getPaymentDetails(linkedPaymentId);
      const detail = res.data?.data?.payment || res.data?.data || res.data?.payment || res.data;
      if (detail && typeof detail === 'object') {
        setSelectedPayment({
          ...row,
          ...detail,
          id: row.id,
          donation_id: row.donation_id,
          payment_id: linkedPaymentId,
          donation_type: row.donation_type,
          typeLabel: row.typeLabel,
        });
      }
    } catch (err) {
      setDetailError(await extractApiError(err, 'Could not refresh full payment details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDownloadPdf = async (row, kind) => {
    const pid = row.payment_id || row.donation_id || (row.source !== 'donations' ? row.id : null);
    if (!pid) return;
    const key = `${pid}_${kind}`;
    setDownloadingKey(key);
    setDownloadError('');

    try {
      const res =
        kind === 'receipt'
          ? await paymentService.downloadReceiptPdf(pid)
          : await paymentService.downloadInvoicePdf(pid);

      const contentType = res.headers?.['content-type'] || 'application/pdf';
      // Guard against JSON error returned with 200 or unexpected format
      if (contentType.includes('application/json') && res.data instanceof Blob) {
        const txt = await res.data.text();
        const parsed = JSON.parse(txt);
        throw new Error(parsed?.message || `Failed to download ${kind}.`);
      }

      const txRef = row.razorpay_payment_id || String(pid).slice(0, 8);
      const fallbackName =
        kind === 'receipt' ? `HelpIt-Receipt-${txRef}.pdf` : `HelpIt-Invoice-${txRef}.pdf`;
      const filename = parseFilenameFromHeader(res.headers?.['content-disposition'], fallbackName);

      triggerBlobDownload(res.data, filename, 'application/pdf');
    } catch (err) {
      const msg = await extractApiError(err, `Failed to download ${kind} PDF.`);
      setDownloadError(msg);
      emitPaymentNotification({
        eventType: 'payment_download_failed',
        title: `${kind === 'receipt' ? 'Receipt' : 'Invoice'} Download Failed`,
        message: msg,
        severity: 'error',
        persist: false,
      });
    } finally {
      setDownloadingKey('');
    }
  };

  return (
    <AppLayout onOpenSos={() => navigate('/feed')}>
      <div className="space-y-6 pb-10">
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl p-6 border border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#22171a] text-white flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-[#171717] tracking-tight">My Payments</h1>
              <p className="text-xs text-[#525252] mt-0.5">
                Transaction history, verified details, PDF receipts, and tax invoices
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchPayments}
              disabled={loading}
              className="px-3.5 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/10 text-[#171717] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/subscriptions')}
              className="px-4 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>Care Plans</span>
            </button>
          </div>
        </div>

        {/* ── FIFO Donation Balance Summary ─────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white rounded-xl p-4 border border-black/8">
            <p className="text-xs font-medium text-[#525252]">Total Donated</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#171717] mt-1">
              {formatINR(walletOverview.lifetime_donated)}
            </p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-amber-200">
            <p className="text-xs font-medium text-[#525252]">Used in Rescues (FIFO)</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#85384f] mt-1">
              {formatINR(walletOverview.utilized_amount)}
            </p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-[#22171a]/20">
            <p className="text-xs font-medium text-[#525252]">Remaining Balance</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#22171a] mt-1">
              {formatINR(walletOverview.remaining_balance)}
            </p>
          </div>
        </div>

        {/* ── Search & Filters ────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/8 space-y-3">
          {/* Quick Category Tabs: All vs Occasional Payment vs Subscription vs Case Specific */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: '', label: 'All Payments', count: payments.length },
              {
                key: 'occasional',
                label: 'Occasional Payment',
                count: payments.filter((p) => p.category === 'occasional').length,
              },
              {
                key: 'subscription',
                label: 'Subscription',
                count: payments.filter(
                  (p) => p.category === 'subscription' || p.category === 'monthly'
                ).length,
              },
              {
                key: 'case_specific',
                label: 'Case Specific',
                count: payments.filter((p) => p.category === 'case_specific').length,
              },
            ].map((tab) => {
              const active = typeFilter === tab.key;
              return (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tab.key);
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#22171a] text-white font-semibold'
                      : 'bg-[#FAFAFA] text-[#525252] border border-black/8 hover:bg-[#F4F4F5] hover:text-[#171717]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-[#204B46]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#204B46]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search UPI txn ID, order ID, invoice…"
                className="w-full text-xs pl-9 pr-3 py-2.5 bg-white border border-[#E6DFC8] rounded-xl outline-none focus:border-[#22171a]"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Payment Type"
              className="text-xs font-bold px-3.5 py-2.5 bg-white border border-[#E6DFC8] rounded-xl outline-none focus:border-[#22171a] text-[#2C2C2C]"
            >
              <option value="">All Payment Types</option>
              <option value="occasional">Occasional Payment</option>
              <option value="subscription">Subscription</option>
              <option value="case_specific">Case Specific</option>
              <option value="monthly">Monthly Donation</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs font-bold px-3.5 py-2.5 bg-white border border-[#E6DFC8] rounded-xl outline-none focus:border-[#22171a] text-[#2C2C2C]"
            >
              <option value="">All Payment Statuses</option>
              <option value="captured">Successful</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>

            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              aria-label="Start Date"
              className="text-xs font-semibold px-3.5 py-2.5 bg-white border border-[#E6DFC8] rounded-xl outline-none focus:border-[#22171a] text-[#2C2C2C]"
            />

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                aria-label="End Date"
                className="flex-1 text-xs font-semibold px-3.5 py-2.5 bg-white border border-[#E6DFC8] rounded-xl outline-none focus:border-[#22171a] text-[#2C2C2C]"
              />
              {(search || typeFilter || statusFilter || startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter('');
                    setStatusFilter('');
                    setStartDate('');
                    setEndDate('');
                    setPage(1);
                  }}
                  className="px-3 py-2.5 rounded-xl bg-[#F5EFE0] hover:bg-[#E6DFC8] text-[#204B46] text-xs font-bold cursor-pointer shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {downloadError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {downloadError}
            </span>
            <button
              type="button"
              onClick={() => setDownloadError('')}
              className="text-rose-700 font-bold cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {/* ── Transactions Table ──────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-black/8 overflow-hidden">
          {loading ? (
            <div className="p-12 text-center space-y-3">
              <Loader2 className="w-7 h-7 text-[#22171a] animate-spin mx-auto" />
              <p className="text-xs font-medium text-[#525252]">Loading your payment records…</p>
            </div>
          ) : error ? (
            <div className="p-10 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" strokeWidth={1.5} />
              <p className="text-sm font-semibold text-[#171717]">Could Not Load Payments</p>
              <p className="text-xs text-rose-700">{error}</p>
              <button
                type="button"
                onClick={fetchPayments}
                className="px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Retry
              </button>
            </div>
          ) : visiblePayments.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <h3 className="text-base font-semibold text-[#171717]">No Payment Records Found</h3>
              <p className="text-xs text-[#525252] max-w-sm mx-auto">
                {search || typeFilter || statusFilter || startDate || endDate
                  ? 'No payments match your current search or filters.'
                  : 'Your completed donations and subscription payments will appear here with downloadable PDF receipts.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAFAFA] border-b border-black/8 text-xs font-medium text-[#525252]">
                    <th className="py-3 px-4">Transaction ID</th>
                    <th className="py-3 px-4">Payment Date</th>
                    <th className="py-3 px-4">Plan / Purpose</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Remaining</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/8 text-xs">
                  {visiblePayments.map((row, idx) => {
                    const pid = row.id || row.donation_id;
                    const resolvedStatusKey = String(
                      row.resolvedStatus || row.payment_status || row.status || ''
                    ).toLowerCase();
                    const isPaidRow = ['captured', 'successful', 'refunded', 'partially_refunded'].includes(
                      resolvedStatusKey
                    );
                    const downloadTargetId = row.payment_id || (isPaidRow ? row.donation_id : null);
                    const upiTxnId =
                      row.upi_transaction_id ||
                      row.payment_method_details?.upi_transaction_id ||
                      row.payment_method_details?.acquirer_rrn ||
                      null;
                    const txId =
                      upiTxnId ||
                      row.razorpay_payment_id ||
                      row.razorpay_order_id ||
                      row.razorpay_subscription_id ||
                      pid ||
                      '—';
                    const planName =
                      row.plan_name ||
                      row.subscription_plan?.plan_name ||
                      row.description ||
                      'NGO Care Contribution';
                    const method = row.method || row.payment_method || 'Razorpay';
                    const typeLabel = row.typeLabel || getDonationTypeLabel(row.donation_type || row.payment_type);
                    const st = getStatusMeta(
                      row.resolvedStatus || row.payment_status || row.status
                    );
                    const isReceiptLoading = downloadingKey === `${downloadTargetId}_receipt`;
                    const isInvoiceLoading = downloadingKey === `${downloadTargetId}_invoice`;

                    return (
                      <tr key={pid || idx} className="hover:bg-[#FAFAFA] transition-colors">
                        <td className="py-3.5 px-4 font-mono text-[#171717] whitespace-nowrap">
                          <div className="font-medium">
                            {upiTxnId ? (
                              <span title={`UPI Transaction ID: ${upiTxnId}`}>
                                UPI: {String(upiTxnId).length > 18 ? `${String(upiTxnId).slice(0, 16)}…` : upiTxnId}
                              </span>
                            ) : String(txId).length > 20 ? (
                              `${String(txId).slice(0, 18)}…`
                            ) : (
                              txId
                            )}
                          </div>
                          {row.invoice_number && (
                            <div className="text-[11px] font-medium text-[#22171a]">
                              {row.invoice_number}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[#525252] font-mono tabular-nums whitespace-nowrap">
                          {formatDate(row.payment_date || row.paid_at || row.created_at)}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#171717] max-w-[200px] truncate">
                          {planName}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#22171a] whitespace-nowrap">
                          {formatINR(row.amount, row.currency)}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums font-medium text-[#525252] whitespace-nowrap">
                          {formatINR(row.remaining_balance ?? 0, row.currency)}
                        </td>
                        <td className="py-3.5 px-4 uppercase text-[11px] font-medium text-[#525252]">
                          {method}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium border ${st.className}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[#525252] whitespace-nowrap">
                          {typeLabel}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenDetails(row)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#F5EFE0] hover:bg-[#E6DFC8] text-[#2C2C2C] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              title="View Payment Details"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#22171a]" />
                              <span>Details</span>
                            </button>
                            {downloadTargetId && (
                              <>
                                <button
                                  type="button"
                                  disabled={isReceiptLoading}
                                  onClick={() => handleDownloadPdf(row, 'receipt')}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#22171a]/10 hover:bg-[#22171a]/20 text-[#22171a] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  title="Download PDF Receipt"
                                >
                                  {isReceiptLoading ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" />
                                  )}
                                  <span>Receipt</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isInvoiceLoading}
                                  onClick={() => handleDownloadPdf(row, 'invoice')}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#e3f04a]/15 hover:bg-[#e3f04a]/25 text-[#b57302] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  title="Download PDF Invoice"
                                >
                                  {isInvoiceLoading ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5" />
                                  )}
                                  <span>Invoice</span>
                                </button>
                              </>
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

          {/* Pagination Footer */}
          {!loading && visiblePayments.length > 0 && (
            <div className="px-5 py-3.5 bg-[#F5EFE0]/60 border-t border-[#E6DFC8] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#204B46]">
                Page {safePage} of {totalFilteredPages} ({filteredPayments.length} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl bg-[#fffcfb] border border-[#E6DFC8] text-[#204B46] font-bold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalFilteredPages}
                  onClick={() => setPage((p) => Math.min(totalFilteredPages, p + 1))}
                  className="px-3 py-1.5 rounded-xl bg-[#fffcfb] border border-[#E6DFC8] text-[#204B46] font-bold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Payment Details Modal ───────────────────────────────────────────── */}
      {detailModalOpen && selectedPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2C2C2C]/65 backdrop-blur-xs animate-fade-in"
          onClick={() => setDetailModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-black/10 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/8 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#22171a] text-white flex items-center justify-center">
                  <CreditCard className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#171717]">Transaction Details</h3>
                  <p className="text-xs font-mono text-[#737373]">
                    {selectedPayment.id || selectedPayment.payment_id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-black/10 text-[#525252] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {detailLoading && (
              <div className="py-3 flex items-center gap-2 text-xs text-[#22171a] font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Fetching latest details from server…</span>
              </div>
            )}

            {detailError && (
              <div className="mb-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                {detailError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="p-4 rounded-xl bg-[#FAFAFA] border border-black/8 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#525252]">
                    Amount Paid
                  </p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#22171a] mt-0.5">
                    {formatINR(selectedPayment.amount, selectedPayment.currency)}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                    getStatusMeta(
                      selectedPayment.resolvedStatus ||
                        selectedPayment.payment_status ||
                        selectedPayment.status
                    ).className
                  }`}
                >
                  {
                    getStatusMeta(
                      selectedPayment.resolvedStatus ||
                        selectedPayment.payment_status ||
                        selectedPayment.status
                    ).label
                  }
                </span>
              </div>

              <div className="p-4 rounded-xl bg-white border border-black/8 space-y-2.5">
                {[
                  ['Record ID', selectedPayment.id || selectedPayment.payment_id],
                  ['Invoice Number', selectedPayment.invoice_number],
                  [
                    'UPI Transaction ID',
                    selectedPayment.upi_transaction_id ||
                      selectedPayment.payment_method_details?.upi_transaction_id ||
                      selectedPayment.payment_method_details?.acquirer_rrn,
                  ],
                  ['UPI ID (VPA)', selectedPayment.payment_method_details?.vpa],
                  ['Razorpay Payment ID', selectedPayment.razorpay_payment_id],
                  ['Order ID', selectedPayment.razorpay_order_id],
                  ['Subscription ID', selectedPayment.razorpay_subscription_id],
                  ['Currency', selectedPayment.currency || 'INR'],
                  [
                    'Payment Method',
                    (selectedPayment.method || selectedPayment.payment_method || '—').toUpperCase(),
                  ],
                  [
                    'Transaction Date',
                    formatDateTime(
                      selectedPayment.payment_date ||
                        selectedPayment.paid_at ||
                        selectedPayment.created_at
                    ),
                  ],
                  [
                    'Payment Type',
                    selectedPayment.typeLabel ||
                      getDonationTypeLabel(
                        selectedPayment.donation_type || selectedPayment.payment_type
                      ),
                  ],
                  ['Case Title', selectedPayment.case_details?.title],
                  [
                    'Plan / Purpose',
                    selectedPayment.plan_name ||
                      selectedPayment.subscription_plan?.plan_name ||
                      selectedPayment.subscription?.plan_name,
                  ],
                ]
                  .filter(([, val]) => Boolean(val))
                  .map(([label, val]) => (
                    <div key={label} className="flex items-start justify-between gap-4">
                      <span className="text-[#204B46] font-semibold shrink-0">{label}</span>
                      <span className="font-mono font-bold text-[#2C2C2C] text-right break-all">
                        {val}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {selectedPayment.payment_id ||
            ['captured', 'successful', 'refunded', 'partially_refunded'].includes(
              String(
                selectedPayment.resolvedStatus ||
                  selectedPayment.payment_status ||
                  selectedPayment.status ||
                  ''
              ).toLowerCase()
            ) ? (
              <div className="flex flex-wrap items-center gap-2 pt-5">
                {(() => {
                  const modalDownloadId = selectedPayment.payment_id || selectedPayment.donation_id;
                  return (
                    <>
                      <button
                        type="button"
                        disabled={downloadingKey === `${modalDownloadId}_receipt`}
                        onClick={() => handleDownloadPdf(selectedPayment, 'receipt')}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Receipt</span>
                      </button>
                      <button
                        type="button"
                        disabled={downloadingKey === `${modalDownloadId}_invoice`}
                        onClick={() => handleDownloadPdf(selectedPayment, 'invoice')}
                        className="flex-1 py-2.5 px-3 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <FileText className="w-4 h-4" strokeWidth={1.5} />
                        <span>Download Invoice</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="pt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setDetailModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
