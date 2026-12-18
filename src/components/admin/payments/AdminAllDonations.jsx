import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  Eye,
  Download,
  FileText,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  X,
  HeartHandshake,
  PawPrint,
  Filter,
  FileSpreadsheet,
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
} from '@/utils/paymentUtils';

const DONATION_TYPE_META = {
  occasional: {
    label: 'Occasional Payment',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  case_specific: {
    label: 'Case Specific',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  subscription: {
    label: 'Subscription',
    badgeClass: 'bg-[#22171a]/10 text-[#22171a] border-[#22171a]/25',
  },
  monthly: {
    label: 'Monthly Donation',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

const getDonationTypeMeta = (type) => {
  const key = String(type || 'occasional').toLowerCase();
  return (
    DONATION_TYPE_META[key] || {
      label: key.replace(/_/g, ' '),
      badgeClass: 'bg-neutral-100 text-neutral-700 border-black/10',
    }
  );
};

export default function AdminAllDonations() {
  const [donations, setDonations] = useState([]);
  const [cases, setCases] = useState([]);
  const [summary, setSummary] = useState({
    filtered_count: 0,
    total_captured_amount: 0,
    total_remaining_balance: 0,
    by_type: {
      occasional: { total: 0, count: 0 },
      case_specific: { total: 0, count: 0 },
      subscription: { total: 0, count: 0 },
      monthly: { total: 0, count: 0 },
    },
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [caseFilter, setCaseFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Detail modal & PDF
  const [selectedDonation, setSelectedDonation] = useState(null);
  const [downloadingKey, setDownloadingKey] = useState('');
  const [downloadErr, setDownloadErr] = useState('');

  const fetchDonations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminPaymentService.getAllDonations({
        page,
        limit: 20,
        status: statusFilter || undefined,
        donation_type: typeFilter || undefined,
        request_id: caseFilter || undefined,
        search: search.trim() || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });

      const payload = res.data?.data ?? res.data ?? {};
      const { items, pagination: pg } = extractListAndPagination(res.data, ['donations']);
      setDonations(items);
      setPagination(pg);

      if (payload.summary) {
        setSummary(payload.summary);
      }
      if (Array.isArray(payload.cases)) {
        setCases(payload.cases);
      }
    } catch (err) {
      setError(await extractApiError(err, 'Failed to fetch donation records.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, typeFilter, caseFilter, search, startDate, endDate]);

  useEffect(() => {
    fetchDonations();
  }, [fetchDonations]);

  const handleDownloadPdf = async (row, kind) => {
    const pid = row?.payment_id;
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
      const txRef = row.razorpay_order_id || String(pid).slice(0, 8);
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

  const handleExportCsv = () => {
    if (!donations.length) return;
    const headers = [
      'Donation ID',
      'Donor Name',
      'Donor Email',
      'Donor Phone',
      'Type',
      'Case / Purpose',
      'Amount (INR)',
      'Remaining Balance (INR)',
      'Order / Ref ID',
      'Method',
      'Status',
      'Date',
    ];
    const escapeCell = (val) => {
      const raw = val === null || val === undefined ? '' : String(val);
      const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
      return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const lines = [headers.join(',')];
    donations.forEach((d) => {
      const purpose = d.case_title
        ? `Case: ${d.case_title}`
        : d.plan_name || getDonationTypeMeta(d.donation_type).label;
      lines.push(
        [
          d.id,
          d.user_name || 'Donor',
          d.user_email || '',
          d.user_phone || '',
          getDonationTypeMeta(d.donation_type).label,
          purpose,
          d.amount,
          d.remaining_balance ?? 0,
          d.razorpay_order_id || '',
          d.payment_method || '',
          getStatusMeta(d.status).label,
          formatDateTime(d.donation_date || d.created_at),
        ]
          .map(escapeCell)
          .join(',')
      );
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(
      blob,
      `HelpIt-Donations-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv'
    );
  };

  const clearAllFilters = () => {
    setSearch('');
    setTypeFilter('');
    setCaseFilter('');
    setStatusFilter('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const hasFilters = Boolean(
    search || typeFilter || caseFilter || statusFilter || startDate || endDate
  );

  const typeCards = [
    {
      key: 'occasional',
      label: 'Occasional Payments',
      data: summary.by_type?.occasional || { total: 0, count: 0 },
      accent: 'border-[#e3f04a]/35 text-[#b57302]',
    },
    {
      key: 'case_specific',
      label: 'Case-Specific Donations',
      data: summary.by_type?.case_specific || { total: 0, count: 0 },
      accent: 'border-sky-200 text-sky-700',
    },
    {
      key: 'subscription',
      label: 'Subscription Plans',
      data: summary.by_type?.subscription || { total: 0, count: 0 },
      accent: 'border-[#22171a]/30 text-[#22171a]',
    },
    {
      key: 'monthly',
      label: 'Monthly Pledges',
      data: summary.by_type?.monthly || { total: 0, count: 0 },
      accent: 'border-emerald-200 text-emerald-700',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top Breakdown Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2 bg-white rounded-2xl p-4 border border-[#22171a]/25 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-neutral-600">
              Captured donations (filtered)
            </span>
            <HeartHandshake className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3">
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#22171a]">
              {formatINR(summary.total_captured_amount)}
            </p>
            <span className="text-xs font-medium font-mono tabular-nums text-neutral-600">
              Pool: {formatINR(summary.total_remaining_balance)}
            </span>
          </div>
        </div>

        {typeCards.map((tc) => {
          const isSelected = typeFilter === tc.key;
          return (
            <button
              key={tc.key}
              type="button"
              onClick={() => {
                setTypeFilter(isSelected ? '' : tc.key);
                if (tc.key !== 'case_specific' && !isSelected) {
                  setCaseFilter('');
                }
                setPage(1);
              }}
              className={`text-left bg-white rounded-2xl p-4 border shadow-xs transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#22171a] ring-2 ring-[#22171a]/15 bg-[#22171a]/5'
                  : 'border-black/8 hover:bg-neutral-50'
              }`}
              title={`Filter by ${tc.label}`}
            >
              <p className="text-xs font-medium text-neutral-500 truncate">
                {tc.label}
              </p>
              <p className="text-lg font-semibold font-mono tabular-nums mt-1 text-neutral-900">
                {formatINR(tc.data.total)}
              </p>
              <p className="text-xs font-mono tabular-nums text-neutral-500 mt-0.5">
                {tc.data.count} successful
              </p>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/8 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search donor name, email, phone, case, plan, or order ID…"
              className="w-full pl-9 pr-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              const next = e.target.value;
              setTypeFilter(next);
              if (next && next !== 'case_specific') {
                setCaseFilter('');
              }
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
            aria-label="Filter by Donation Type"
          >
            <option value="">All Donation Types</option>
            <option value="occasional">Occasional Payment</option>
            <option value="case_specific">Case Specific</option>
            <option value="subscription">Subscription</option>
            <option value="monthly">Monthly Donation</option>
          </select>

          <select
            value={caseFilter}
            onChange={(e) => {
              const nextCase = e.target.value;
              setCaseFilter(nextCase);
              if (nextCase && !typeFilter) {
                setTypeFilter('case_specific');
              }
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a] lg:col-span-2"
            aria-label="Filter by Specific Rescue Case"
          >
            <option value="">All Rescue Cases (or General Pool)</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} {c.animal_type ? `(${c.animal_type})` : ''} — {c.donation_count} donations ({formatINR(c.total_raised)})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
            aria-label="Filter by Status"
          >
            <option value="">All Statuses</option>
            <option value="captured">Successful</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-neutral-600 font-medium flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-[#22171a]" />
              Date range:
            </span>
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
            {hasFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-[#22171a] font-medium cursor-pointer transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={loading || donations.length === 0}
              className="py-2 px-3 rounded-lg bg-[#22171a] hover:bg-[#2a181c] disabled:opacity-50 text-white font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={fetchDonations}
              disabled={loading}
              className="py-2 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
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

      {/* Unified Donations Table */}
      <div className="bg-white rounded-2xl border border-black/8 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-[#22171a] animate-spin mx-auto" />
            <p className="text-xs text-neutral-600 font-medium">Loading all donation records…</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
            <p className="text-xs text-rose-700">{error}</p>
          </div>
        ) : donations.length === 0 ? (
          <div className="p-12 text-center space-y-2 text-xs text-neutral-600">
            <p className="font-semibold text-neutral-900">No donation records matched your filters.</p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-[#22171a] font-medium cursor-pointer transition-colors"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-black/8 text-[11px] font-medium text-neutral-500">
                  <th className="py-3 px-4">Donor</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Case / Purpose</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Remaining balance</th>
                  <th className="py-3 px-4">Order / Ref ID</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {donations.map((row) => {
                  const typeMeta = getDonationTypeMeta(row.donation_type);
                  const st = getStatusMeta(row.status);
                  const orderRef = row.razorpay_order_id || row.razorpay_subscription_id || row.id;

                  return (
                    <tr key={row.id} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-semibold text-neutral-900">{row.user_name || 'Supporter'}</p>
                        <p className="text-[11px] text-neutral-500">
                          {row.user_email || row.user_phone || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatDate(row.donation_date || row.created_at)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-[230px]">
                        {row.request_id && row.case_title ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCaseFilter(row.request_id);
                              setTypeFilter('case_specific');
                              setPage(1);
                            }}
                            className="text-left group cursor-pointer"
                            title="Filter all donations for this case"
                          >
                            <p className="font-semibold text-[#22171a] group-hover:underline flex items-center gap-1 truncate">
                              <PawPrint className="w-3 h-3 shrink-0 text-[#9e4760]" />
                              <span className="truncate">{row.case_title}</span>
                            </p>
                            <p className="text-[11px] text-neutral-500 capitalize">
                              {row.case_animal_type || 'Rescue'} · {row.case_status || 'active'}
                            </p>
                          </button>
                        ) : row.plan_name ? (
                          <p className="font-medium text-neutral-900 truncate">{row.plan_name}</p>
                        ) : (
                          <p className="text-neutral-600 font-medium">
                            {row.donation_type === 'monthly'
                              ? 'Monthly Relief Pledge'
                              : 'Immediate Recovery Care Fund'}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#22171a] whitespace-nowrap">
                        {formatINR(row.amount)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-medium text-neutral-700 whitespace-nowrap">
                        {formatINR(row.remaining_balance ?? 0)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                        {String(orderRef).length > 18
                          ? `${String(orderRef).slice(0, 16)}…`
                          : orderRef}
                      </td>
                      <td className="py-3 px-4 uppercase text-[11px] font-medium text-neutral-600">
                        {row.payment_method || 'Razorpay'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${st.className}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedDonation(row)}
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#22171a]" />
                            <span>View</span>
                          </button>
                          {row.payment_id && (
                            <>
                              <button
                                type="button"
                                disabled={downloadingKey === `${row.payment_id}_receipt`}
                                onClick={() => handleDownloadPdf(row, 'receipt')}
                                className="px-2 py-1.5 rounded-lg bg-[#22171a]/10 hover:bg-[#22171a]/20 text-[#22171a] text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                                title="Download Receipt PDF"
                              >
                                {downloadingKey === `${row.payment_id}_receipt` ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={downloadingKey === `${row.payment_id}_invoice`}
                                onClick={() => handleDownloadPdf(row, 'invoice')}
                                className="px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                                title="Download Invoice PDF"
                              >
                                {downloadingKey === `${row.payment_id}_invoice` ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <FileText className="w-3.5 h-3.5" />
                                )}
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

        {/* Pagination */}
        {!loading && donations.length > 0 && (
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

      {/* Donation Details Modal */}
      {selectedDonation && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedDonation(null)}
        >
          <div
            className="bg-white border border-black/8 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 text-neutral-900 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <h3 className="text-base font-semibold text-neutral-900">Donation Record Details</h3>
              <button
                type="button"
                onClick={() => setSelectedDonation(null)}
                className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {[
                ['Donation ID', selectedDonation.id],
                ['Donor', selectedDonation.user_name],
                ['Email', selectedDonation.user_email],
                ['Phone', selectedDonation.user_phone],
                ['Type', getDonationTypeMeta(selectedDonation.donation_type).label],
                ['Rescue Case', selectedDonation.case_title],
                ['Case Status', selectedDonation.case_status],
                ['Plan Name', selectedDonation.plan_name],
                ['Amount', formatINR(selectedDonation.amount)],
                ['Remaining Balance', formatINR(selectedDonation.remaining_balance ?? 0)],
                ['Status', getStatusMeta(selectedDonation.status).label],
                ['Order Ref', selectedDonation.razorpay_order_id],
                ['Method', selectedDonation.payment_method],
                ['Invoice #', selectedDonation.invoice_number],
                ['Date', formatDateTime(selectedDonation.donation_date || selectedDonation.created_at)],
              ]
                .filter(([, v]) => Boolean(v))
                .map(([label, val]) => (
                  <div key={label} className="flex justify-between gap-4 py-1.5 border-b border-black/8">
                    <span className="text-neutral-600 font-medium">{label}</span>
                    <span className="font-mono tabular-nums font-semibold text-neutral-900 text-right break-all">{val}</span>
                  </div>
                ))}
            </div>

            {selectedDonation.payment_id && (
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={downloadingKey === `${selectedDonation.payment_id}_receipt`}
                  onClick={() => handleDownloadPdf(selectedDonation, 'receipt')}
                  className="flex-1 py-2.5 px-3 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Receipt PDF</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingKey === `${selectedDonation.payment_id}_invoice`}
                  onClick={() => handleDownloadPdf(selectedDonation, 'invoice')}
                  className="flex-1 py-2.5 px-3 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  <span>Invoice PDF</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
