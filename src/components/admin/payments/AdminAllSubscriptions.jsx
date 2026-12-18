import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  Eye,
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
} from '@/utils/paymentUtils';

export default function AdminAllSubscriptions() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [plans, setPlans] = useState([]);
  const [selectedSub, setSelectedSub] = useState(null);

  useEffect(() => {
    adminPaymentService
      .getPlans({ include_inactive: true })
      .then((res) => {
        const { items } = extractListAndPagination(res.data, ['plans', 'subscription_plans']);
        setPlans(items);
      })
      .catch(() => {});
  }, []);

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminPaymentService.getAllSubscriptions({
        page,
        limit: 20,
        status: statusFilter || undefined,
        plan_id: planFilter || undefined,
        search: search.trim() || undefined,
      });
      const { items, pagination: pg } = extractListAndPagination(res.data, [
        'subscriptions',
        'user_subscriptions',
      ]);
      setSubscriptions(items);
      setPagination(pg);
    } catch (err) {
      setError(await extractApiError(err, 'Failed to fetch user subscriptions.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, planFilter, search]);

  useEffect(() => {
    fetchSubscriptions();
  }, [fetchSubscriptions]);

  const visibleSubs = useMemo(() => {
    return subscriptions.filter((s) => {
      if (statusFilter) {
        if (String(s.subscription_status || s.status || '').toLowerCase() !== statusFilter.toLowerCase()) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const text = [
          s.user_name,
          s.user?.name,
          s.user_email,
          s.user?.email,
          s.id,
          s.razorpay_subscription_id,
          s.plan_name,
          s.plan?.plan_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [subscriptions, statusFilter, search]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex-1 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search user name, email, subscription ID, plan…"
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
            <option value="">All Subscription Statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="halted">Halted</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
            <option value="completed">Completed</option>
          </select>

          <select
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-black/10 rounded-lg text-neutral-800 font-medium outline-none focus:border-[#22171a]"
          >
            <option value="">All Plans</option>
            {plans.map((p) => (
              <option key={p.id || p._id} value={p.id || p._id}>
                {p.plan_name || p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={fetchSubscriptions}
          disabled={loading}
          className="px-3.5 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 font-medium flex items-center gap-1.5 cursor-pointer self-start sm:self-auto transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-black/8 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-[#22171a] animate-spin mx-auto" />
            <p className="text-xs text-neutral-600 font-medium">Loading all subscriptions…</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
            <p className="text-xs text-rose-700">{error}</p>
          </div>
        ) : visibleSubs.length === 0 ? (
          <div className="p-12 text-center text-xs text-neutral-500">
            No subscriptions found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-black/8 text-[11px] font-medium text-neutral-500">
                  <th className="py-3 px-4">User name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Subscription ID</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Start date</th>
                  <th className="py-3 px-4">Renewal date</th>
                  <th className="py-3 px-4">Expiry date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {visibleSubs.map((s, idx) => {
                  const subId = s.razorpay_subscription_id || s.subscription_id || s.id;
                  const planName = s.plan_name || s.plan?.plan_name || s.subscription_plan?.plan_name || '—';
                  const amount = s.subscribed_amount ?? s.amount ?? s.plan_amount ?? s.plan?.amount ?? 0;
                  const st = getStatusMeta(s.subscription_status || s.status);

                  return (
                    <tr key={s.id || subId || idx} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3 px-4 font-semibold text-neutral-900 whitespace-nowrap">
                        {s.user_name || s.user?.name || 'User'}
                      </td>
                      <td className="py-3 px-4 text-neutral-600 whitespace-nowrap">
                        {s.user_email || s.user?.email || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                        {String(subId || '—').slice(0, 18)}
                      </td>
                      <td className="py-3 px-4 text-neutral-800 font-medium whitespace-nowrap">{planName}</td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#22171a] whitespace-nowrap">
                        {formatINR(amount, s.currency)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatDate(s.start_date || s.current_start || s.created_at)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatDate(s.next_billing_date || s.charge_at || s.renewal_date || s.current_end)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatDate(s.expiry_date || s.end_date || s.ended_at)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${st.className}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedSub(s)}
                          className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#22171a]" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && visibleSubs.length > 0 && (
          <div className="px-5 py-3.5 bg-neutral-50 border-t border-black/8 flex items-center justify-between text-xs text-neutral-600">
            <span className="font-mono tabular-nums">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} subscriptions)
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

      {selectedSub && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedSub(null)}
        >
          <div
            className="bg-white border border-black/8 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 text-neutral-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <h3 className="text-base font-semibold text-neutral-900">Subscription Details</h3>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
                className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['Local ID', selectedSub.id],
                ['Razorpay Subscription ID', selectedSub.razorpay_subscription_id],
                ['User', selectedSub.user_name || selectedSub.user?.name],
                ['Email', selectedSub.user_email || selectedSub.user?.email],
                ['Plan', selectedSub.plan_name || selectedSub.plan?.plan_name],
                ['Amount', formatINR(selectedSub.subscribed_amount ?? selectedSub.amount ?? selectedSub.plan_amount ?? selectedSub.plan?.amount, selectedSub.currency)],
                ['Status', getStatusMeta(selectedSub.subscription_status || selectedSub.status).label],
                ['Paid Cycles', selectedSub.paid_cycles ?? selectedSub.paid_count],
                ['Total Cycles', selectedSub.total_cycles],
                ['Start Date', formatDateTime(selectedSub.start_date || selectedSub.created_at)],
                ['Next Billing', formatDateTime(selectedSub.next_billing_date || selectedSub.charge_at)],
                ['Expiry Date', formatDateTime(selectedSub.expiry_date || selectedSub.end_date)],
                ['Cancellation Reason', selectedSub.cancellation_reason],
              ]
                .filter(([, v]) => v !== undefined && v !== null && v !== '')
                .map(([label, val]) => (
                  <div key={label} className="flex justify-between gap-4 py-1.5 border-b border-black/8">
                    <span className="text-neutral-600 font-medium">{label}</span>
                    <span className="font-mono tabular-nums font-semibold text-neutral-900 text-right break-all">{val}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
