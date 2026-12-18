import React from 'react';
import { BarChart3, PieChart, TrendingUp, TrendingDown } from 'lucide-react';

const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const formatMonthLabel = (ym) => {
  if (!ym || typeof ym !== 'string' || !ym.includes('-')) return ym || '—';
  const [y, m] = ym.split('-');
  const dt = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(dt.getTime())) return ym;
  return dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

/**
 * Grouped SVG Bar Chart comparing Monthly Inflow (Donations & Subscriptions) vs Disbursed Expenses.
 */
export function CashflowBarChart({ series = [], lifetimeRaised = 0, lifetimeExpenses = 0 }) {
  const netBalance = Number(lifetimeRaised || 0) - Number(lifetimeExpenses || 0);
  const maxVal = Math.max(
    1,
    ...series.map((s) => Math.max(Number(s.inflow || 0), Number(s.expense || 0)))
  );
  const yTicks = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div className="bg-white rounded-2xl p-6 border border-black/8 flex flex-col justify-between space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#171717] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#22171a]" strokeWidth={1.5} />
            <span>Cashflow Analytics: Inflow vs Medical Outflow</span>
          </h3>
          <p className="text-xs text-[#525252] mt-0.5">
            Monthly verified donations &amp; subscriptions compared with clinic/rescue expenses
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span
            className={`px-3 py-1 rounded-md font-mono tabular-nums font-semibold border flex items-center gap-1.5 ${
              netBalance >= 0
                ? 'bg-[#22171a]/8 text-[#22171a] border-[#22171a]/15'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            {netBalance >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5" strokeWidth={1.5} />
            ) : (
              <TrendingDown className="w-3.5 h-3.5" strokeWidth={1.5} />
            )}
            <span>Net Pool: {fmtINR(netBalance)}</span>
          </span>
        </div>
      </div>

      {series.length === 0 ? (
        <div className="py-14 text-center rounded-xl bg-[#FAFAFA] border border-dashed border-black/15 text-xs text-[#525252]">
          Monthly cashflow bars will appear automatically once donations or expenses are recorded.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-5 text-xs font-medium text-[#525252]">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#22171a] inline-block" />
              <span>Donations &amp; Subscriptions Inflow</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#9e4760] inline-block" />
              <span>Medical &amp; Rescue Expenses</span>
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <div className="min-w-[420px] grid grid-cols-[56px_1fr] gap-2 items-stretch">
              {/* Y-Axis */}
              <div className="flex flex-col justify-between text-right pr-2 py-1 text-[11px] font-mono tabular-nums text-[#737373] h-52">
                {yTicks.map((t) => (
                  <span key={t}>{fmtINR(Math.round(maxVal * t))}</span>
                ))}
              </div>

              {/* Plot Area */}
              <div className="relative h-52 border-l border-b border-black/10 px-3 flex items-end justify-around gap-3">
                {/* Horizontal Gridlines */}
                {yTicks.slice(0, 4).map((t) => (
                  <div
                    key={t}
                    className="absolute left-0 right-0 border-t border-dashed border-black/8 pointer-events-none"
                    style={{ bottom: `${t * 100}%` }}
                  />
                ))}

                {series.map((pt) => {
                  const inflowPct = pt.inflow > 0 ? Math.max(4, Math.round((pt.inflow / maxVal) * 100)) : 0;
                  const expensePct = pt.expense > 0 ? Math.max(4, Math.round((pt.expense / maxVal) * 100)) : 0;
                  return (
                    <div
                      key={pt.month}
                      className="flex-1 max-w-[76px] h-full flex flex-col justify-end items-center gap-1.5 z-10 group"
                    >
                      <div className="w-full h-full flex items-end justify-center gap-1.5 pb-0.5">
                        <div
                          className="w-5 sm:w-6 rounded-t-md bg-[#22171a] hover:bg-[#2a181c] transition-colors relative"
                          style={{ height: `${inflowPct}%` }}
                          title={`${formatMonthLabel(pt.month)} Inflow: ${fmtINR(pt.inflow)} (${pt.txCount || 0} tx)`}
                        />
                        <div
                          className="w-5 sm:w-6 rounded-t-md bg-[#9e4760] hover:bg-[#85384f] transition-colors relative"
                          style={{ height: `${expensePct}%` }}
                          title={`${formatMonthLabel(pt.month)} Expenses: ${fmtINR(pt.expense)}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* X-Axis Labels */}
              <div />
              <div className="px-3 flex items-center justify-around gap-3">
                {series.map((pt) => (
                  <div key={pt.month} className="flex-1 max-w-[76px] text-center">
                    <p className="text-xs font-medium text-[#171717]">{formatMonthLabel(pt.month)}</p>
                    <p className="text-[11px] font-mono tabular-nums text-[#22171a] font-medium truncate">
                      {fmtINR(pt.inflow)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Multi-segment SVG Donut Chart displaying Funding Mix across payment categories.
 */
export function FundingMixDonutChart({ segments = [], totalRaised = 0, totalTransactions = 0 }) {
  const radius = 15.91549430918954; // Circumference = 100 for clean percentage dasharray
  const hasData = totalRaised > 0;

  return (
    <div className="bg-white rounded-2xl p-6 border border-black/8 flex flex-col justify-between space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#171717] flex items-center gap-2">
            <PieChart className="w-4 h-4 text-[#9e4760]" strokeWidth={1.5} />
            <span>Revenue Mix by Payment Type</span>
          </h3>
          <p className="text-xs text-[#525252] mt-0.5">
            Share across Subscriptions, Occasional &amp; Case-Specific funding
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums font-medium text-[#22171a] bg-[#22171a]/8 px-2.5 py-1 rounded-md">
          {totalTransactions} Verified Tx
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        {/* SVG Donut */}
        <div className="relative w-36 h-36 shrink-0">
          <svg viewBox="0 0 42 42" className="w-full h-full -rotate-90">
            <circle
              cx="21"
              cy="21"
              r={radius}
              fill="transparent"
              stroke="#E5E7EB"
              strokeWidth="5.5"
            />
            {hasData &&
              segments
                .filter((s) => s.dash > 0)
                .map((seg) => (
                  <circle
                    key={seg.key}
                    cx="21"
                    cy="21"
                    r={radius}
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="5.5"
                    strokeDasharray={`${seg.dash} ${100 - seg.dash}`}
                    strokeDashoffset={-seg.offset}
                    strokeLinecap="butt"
                  >
                    <title>{`${seg.label}: ${fmtINR(seg.total)} (${seg.pct}%)`}</title>
                  </circle>
                ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
            <span className="text-[11px] font-medium text-[#525252]">
              Total Pool
            </span>
            <span className="font-mono tabular-nums text-sm font-semibold text-[#171717] leading-tight mt-0.5">
              {fmtINR(totalRaised)}
            </span>
          </div>
        </div>

        {/* Legend Breakdown */}
        <div className="flex-1 w-full space-y-2">
          {segments.map((seg) => (
            <div
              key={seg.key}
              className="p-2.5 rounded-xl bg-[#FAFAFA] border border-black/8 flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <div className="min-w-0">
                  <p className="font-semibold text-[#171717] truncate">{seg.label}</p>
                  <p className="text-[11px] text-[#737373] tabular-nums">
                    {seg.count} {seg.count === 1 ? 'payment' : 'payments'}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono tabular-nums font-semibold text-[#22171a]">{fmtINR(seg.total)}</p>
                <p className="text-[11px] font-mono tabular-nums text-[#737373]">{seg.pct}%</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Compact SVG Circular Progress Ring for Rescue Case Resolution Rate.
 */
export function ResolutionRadialGauge({ rate = 100 }) {
  const clamped = Math.max(0, Math.min(100, Number(rate || 0)));
  const radius = 15.91549430918954;

  return (
    <div className="relative w-16 h-16 shrink-0">
      <svg viewBox="0 0 42 42" className="w-full h-full -rotate-90">
        <circle cx="21" cy="21" r={radius} fill="transparent" stroke="#E5E7EB" strokeWidth="4.5" />
        <circle
          cx="21"
          cy="21"
          r={radius}
          fill="transparent"
          stroke="#22171a"
          strokeWidth="4.5"
          strokeDasharray={`${clamped} ${100 - clamped}`}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="font-mono tabular-nums text-xs font-semibold text-[#22171a]">{clamped}%</span>
      </div>
    </div>
  );
}
