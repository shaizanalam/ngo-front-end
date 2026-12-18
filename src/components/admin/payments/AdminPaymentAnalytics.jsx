import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  Download,
  RefreshCw,
  AlertCircle,
  Loader2,
  PlayCircle,
  CheckCircle2,
  TrendingUp,
  X,
  Calendar,
} from 'lucide-react';
import adminPaymentService from '@/services/adminPaymentService';
import {
  formatINR,
  extractApiError,
  parseFilenameFromHeader,
  triggerBlobDownload,
  emitPaymentNotification,
} from '@/utils/paymentUtils';

const METRIC_DEFINITIONS = [
  { keys: ['total_collected_amount', 'net_captured_amount', 'total_revenue', 'revenue'], label: 'Total Collected Revenue', format: 'currency', tone: 'teal' },
  { keys: ['monthly_revenue'], label: 'This Month Revenue', format: 'currency', tone: 'emerald' },
  { keys: ['yearly_revenue'], label: 'This Year Revenue', format: 'currency', tone: 'amber' },
  { keys: ['total_successful_payments', 'successful_payments', 'captured_payments'], label: 'Successful Payments', format: 'number', tone: 'emerald' },
  { keys: ['total_active_subscriptions', 'active_subscriptions'], label: 'Active Subscriptions', format: 'number', tone: 'teal' },
  { keys: ['total_pending_payments', 'pending_payments'], label: 'Pending Payments', format: 'number', tone: 'amber' },
  { keys: ['total_failed_payments', 'failed_payments'], label: 'Failed Payments', format: 'number', tone: 'rose' },
  { keys: ['total_refunded_amount', 'refund_amount', 'refunded_amount'], label: 'Refunded Amount', format: 'currency', tone: 'purple' },
];

const TONE_CLASSES = {
  emerald: 'border-[#22171a]/20 bg-white text-[#22171a]',
  rose: 'border-rose-200 bg-white text-rose-700',
  amber: 'border-amber-200 bg-white text-amber-800',
  teal: 'border-[#22171a]/25 bg-white text-[#22171a]',
  purple: 'border-purple-200 bg-white text-purple-700',
  slate: 'border-black/8 bg-white text-neutral-900',
};

const pickMetricValue = (obj, keys) => {
  if (!obj || typeof obj !== 'object') return undefined;
  const flattened = {
    ...(typeof obj.payments === 'object' && obj.payments ? obj.payments : {}),
    ...(typeof obj.subscriptions === 'object' && obj.subscriptions ? obj.subscriptions : {}),
    ...obj,
  };
  for (const k of keys) {
    if (flattened[k] !== undefined && flattened[k] !== null) return flattened[k];
  }
  return undefined;
};

export default function AdminPaymentAnalytics() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState('');

  // Lifecycle Check Confirmation Modal
  const [lifecycleModalOpen, setLifecycleModalOpen] = useState(false);
  const [lifecycleConfirmed, setLifecycleConfirmed] = useState(false);
  const [runningLifecycle, setRunningLifecycle] = useState(false);
  const [lifecycleResult, setLifecycleResult] = useState('');

  const fetchStatistics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminPaymentService.getPaymentStatistics({
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      const data = res.data?.data ?? res.data ?? null;
      setStats(data);
    } catch (err) {
      setError(await extractApiError(err, 'Failed to load payment statistics.'));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchStatistics();
  }, [fetchStatistics]);

  const handleExportCsv = async () => {
    setExporting(true);
    setExportMsg('');
    try {
      const res = await adminPaymentService.exportPaymentReport({
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });

      const contentType = res.headers?.['content-type'] || 'text/csv';
      if (contentType.includes('application/json') && res.data instanceof Blob) {
        const text = await res.data.text();
        const parsed = JSON.parse(text);
        if (parsed?.success === false) {
          throw new Error(parsed.message || 'Export failed.');
        }
        // If backend returned JSON rows instead of CSV, convert safely or download JSON
        const rows = Array.isArray(parsed?.data) ? parsed.data : Array.isArray(parsed) ? parsed : null;
        if (rows && rows.length > 0) {
          const headers = Object.keys(rows[0]);
          const csvLines = [
            headers.join(','),
            ...rows.map((r) =>
              headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
            ),
          ];
          triggerBlobDownload(
            csvLines.join('\n'),
            `HelpIt-Payment-Report-${new Date().toISOString().slice(0, 10)}.csv`,
            'text/csv;charset=utf-8'
          );
        } else {
          triggerBlobDownload(
            JSON.stringify(parsed, null, 2),
            `HelpIt-Payment-Report-${new Date().toISOString().slice(0, 10)}.json`,
            'application/json'
          );
        }
      } else {
        const fallback = `HelpIt-Payment-Report-${new Date().toISOString().slice(0, 10)}.csv`;
        const filename = parseFilenameFromHeader(res.headers?.['content-disposition'], fallback);
        triggerBlobDownload(res.data, filename, contentType);
      }

      setExportMsg('Payment report exported.');
    } catch (err) {
      setExportMsg(`Error: ${await extractApiError(err, 'Failed to export payment report.')}`);
    } finally {
      setExporting(false);
    }
  };

  const handleRunLifecycleCheck = async () => {
    if (!lifecycleConfirmed) return;
    setRunningLifecycle(true);
    setLifecycleResult('');
    try {
      const res = await adminPaymentService.triggerLifecycleCheck();
      const msg = res.data?.message || 'Subscription lifecycle check completed.';
      setLifecycleResult(msg);
      emitPaymentNotification({
        eventType: 'subscription_lifecycle_checked',
        title: 'Lifecycle Check Completed',
        message: msg,
        severity: 'success',
        persist: false,
      });
      setTimeout(() => {
        setLifecycleModalOpen(false);
        setLifecycleConfirmed(false);
      }, 1400);
      fetchStatistics();
    } catch (err) {
      setLifecycleResult(`Error: ${await extractApiError(err, 'Lifecycle check failed.')}`);
    } finally {
      setRunningLifecycle(false);
    }
  };

  // Extract only metrics actually present in API response
  const availableMetrics = METRIC_DEFINITIONS.map((def) => {
    const val = pickMetricValue(stats, def.keys);
    return val !== undefined ? { ...def, value: val } : null;
  }).filter(Boolean);

  // Extract any time-series or breakdown array returned by backend
  const trendSeries = Array.isArray(stats?.revenue_trend)
    ? stats.revenue_trend
    : Array.isArray(stats?.daily_revenue)
      ? stats.daily_revenue
      : Array.isArray(stats?.monthly_revenue)
        ? stats.monthly_revenue
        : [];

  const breakdownSeries = Array.isArray(stats?.status_breakdown)
    ? stats.status_breakdown
    : Array.isArray(stats?.method_breakdown)
      ? stats.method_breakdown
      : [];

  const planWiseStats = Array.isArray(stats?.plan_wise_statistics) ? stats.plan_wise_statistics : [];

  return (
    <div className="space-y-6">
      {/* Toolbar: Date Filters, Export CSV, Lifecycle Check */}
      <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-2 text-neutral-600 font-medium">
            <Calendar className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
            <span>Date filter:</span>
          </div>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Statistics Start Date"
            className="px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 font-mono text-xs outline-none focus:border-[#22171a]"
          />
          <span className="text-neutral-400 font-medium">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="Statistics End Date"
            className="px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 font-mono text-xs outline-none focus:border-[#22171a]"
          />
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="px-3 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-medium cursor-pointer transition-colors"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchStatistics}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Export CSV Report</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLifecycleConfirmed(false);
              setLifecycleResult('');
              setLifecycleModalOpen(true);
            }}
            className="px-4 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            <span>Check Lifecycle</span>
          </button>
        </div>
      </div>

      {exportMsg && (
        <div
          className={`p-3 rounded-xl text-xs font-medium border ${
            !exportMsg.startsWith('Error:')
              ? 'bg-[#22171a]/10 border-[#22171a]/20 text-[#22171a]'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {exportMsg}
        </div>
      )}

      {/* KPI Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-5 border border-black/8 space-y-3">
              <div className="h-3 w-24 bg-neutral-200 rounded" />
              <div className="h-8 w-32 bg-neutral-100 rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl p-8 border border-rose-200 text-center space-y-3">
          <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
          <p className="text-sm font-semibold text-neutral-900">Failed to Load Payment Statistics</p>
          <p className="text-xs text-rose-700">{error}</p>
          <button
            type="button"
            onClick={fetchStatistics}
            className="px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-medium cursor-pointer transition-colors"
          >
            Retry
          </button>
        </div>
      ) : availableMetrics.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-black/8 text-center text-xs text-neutral-500">
          No recognized statistics fields were returned by `/admin/payments/statistics`.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {availableMetrics.map((m) => (
            <div
              key={m.label}
              className={`rounded-2xl p-5 border shadow-xs ${TONE_CLASSES[m.tone] || TONE_CLASSES.slate}`}
            >
              <p className="text-xs font-medium text-neutral-500">{m.label}</p>
              <p className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums mt-2 tracking-tight">
                {m.format === 'currency' ? formatINR(m.value) : Number(m.value).toLocaleString('en-IN')}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Plan-Wise Revenue & Subscriber Performance Chart */}
      {planWiseStats.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                <span>Plan-Wise Revenue &amp; Active Subscribers</span>
              </h3>
              <p className="text-xs text-neutral-500">
                Contribution breakdown across subscription care plans
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-medium text-[#22171a] bg-[#22171a]/10 px-2.5 py-1 rounded-md">
              {planWiseStats.length} plans tracked
            </span>
          </div>
          <div className="space-y-3">
            {planWiseStats.map((pl) => {
              const maxRev = Math.max(...planWiseStats.map((x) => Number(x.plan_revenue || 0)), 1);
              const revPct = Math.max(4, Math.round((Number(pl.plan_revenue || 0) / maxRev) * 100));
              return (
                <div key={pl.plan_id} className="p-3.5 rounded-xl bg-neutral-50 border border-black/8 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-neutral-900">{pl.plan_name}</span>
                      <span className="ml-2 text-[11px] font-mono tabular-nums text-neutral-500 font-medium">
                        ({formatINR(pl.plan_amount)} · {pl.active_subscribers} active / {pl.total_subscribers} total)
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#22171a]">
                      {formatINR(pl.plan_revenue)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-white border border-black/8 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#22171a] rounded-full transition-opacity duration-500"
                      style={{ width: `${pl.plan_revenue > 0 ? revPct : 2}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Charts Section (Rendered only when backend provides suitable chart data) */}
      {(trendSeries.length > 0 || breakdownSeries.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {trendSeries.length > 0 && (
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#22171a]" strokeWidth={1.75} />
                <span>Revenue Trend</span>
              </h3>
              <div className="space-y-3">
                {trendSeries.map((pt, i) => {
                  const val = Number(pt.revenue ?? pt.amount ?? pt.total ?? 0);
                  const maxVal = Math.max(
                    ...trendSeries.map((x) => Number(x.revenue ?? x.amount ?? x.total ?? 0)),
                    1
                  );
                  const pct = Math.max(4, Math.round((val / maxVal) * 100));
                  const label = pt.date || pt.month || pt.period || pt.label || `#${i + 1}`;
                  return (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-mono tabular-nums text-neutral-600">{label}</span>
                        <span className="font-mono tabular-nums font-semibold text-[#22171a]">{formatINR(val)}</span>
                      </div>
                      <div className="w-full h-2.5 bg-neutral-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#22171a] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {breakdownSeries.length > 0 && (
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs space-y-4">
              <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
                <span>Payment Breakdown</span>
              </h3>
              <div className="space-y-3">
                {breakdownSeries.map((item, i) => {
                  const count = Number(item.count ?? item.total ?? 0);
                  const maxCount = Math.max(
                    ...breakdownSeries.map((x) => Number(x.count ?? x.total ?? 0)),
                    1
                  );
                  const pct = Math.max(4, Math.round((count / maxCount) * 100));
                  const label = item.status || item.method || item.type || item.label || `Group ${i + 1}`;
                  return (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="capitalize font-medium text-neutral-800">{label}</span>
                        <span className="font-mono tabular-nums font-semibold text-[#22171a]">
                          {count} {item.amount !== undefined ? `(${formatINR(item.amount)})` : ''}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-neutral-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#9e4760] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Lifecycle Confirmation Dialog */}
      {lifecycleModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !runningLifecycle && setLifecycleModalOpen(false)}
        >
          <div
            className="bg-white border border-black/8 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 text-neutral-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <PlayCircle className="w-5 h-5 text-[#9e4760]" strokeWidth={1.75} />
                <span>Trigger Subscription Lifecycle Check</span>
              </h3>
              <button
                type="button"
                onClick={() => !runningLifecycle && setLifecycleModalOpen(false)}
                className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-neutral-600 leading-relaxed">
              This will invoke <code className="text-[#22171a] font-mono font-medium">/admin/subscriptions/check-lifecycle</code> to evaluate expiring/expired subscriptions and dispatch backend renewal reminders.
            </p>

            <label className="flex items-center gap-2 text-xs font-medium text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={lifecycleConfirmed}
                onChange={(e) => setLifecycleConfirmed(e.target.checked)}
                className="w-4 h-4 accent-[#22171a] rounded"
              />
              <span>Confirm manual lifecycle processing now</span>
            </label>

            {lifecycleResult && (
              <p
                className={`text-xs font-medium p-3 rounded-lg border ${
                  !lifecycleResult.startsWith('Error:')
                    ? 'bg-[#22171a]/10 border-[#22171a]/20 text-[#22171a]'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {lifecycleResult}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={runningLifecycle}
                onClick={() => setLifecycleModalOpen(false)}
                className="flex-1 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-700 text-xs font-medium cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!lifecycleConfirmed || runningLifecycle}
                onClick={handleRunLifecycleCheck}
                className="flex-1 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
              >
                {runningLifecycle ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Running…</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Run Lifecycle Check</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
