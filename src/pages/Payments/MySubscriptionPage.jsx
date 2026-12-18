import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Repeat,
  Calendar,
  RefreshCw,
  AlertCircle,
  XCircle,
  CreditCard,
  Clock,
  Receipt,
  Loader2,
  X,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import useAuthStore from '@/store/authStore';
import { userAPI } from '@/services/api';
import subscriptionService from '@/services/subscriptionService';
import paymentService from '@/services/paymentService';
import { openRazorpayCheckout, resolveRazorpayPublicKey } from '@/services/razorpayService';
import { AppLayout } from '@/components/layout/AppLayout';
import {
  formatINR,
  formatDate,
  formatDateTime,
  formatPlanDuration,
  getStatusMeta,
  extractApiError,
  extractListAndPagination,
  emitPaymentNotification,
} from '@/utils/paymentUtils';

export default function MySubscriptionPage() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuthStore();

  const [subscription, setSubscription] = useState(null);
  const [recentPayments, setRecentPayments] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Cancel Modal
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelAtCycleEnd, setCancelAtCycleEnd] = useState(false);
  const [cancelReason, setCancelReason] = useState('User requested cancellation');
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  // Renew / Switch Plan Modal
  const [renewModalOpen, setRenewModalOpen] = useState(false);
  const [renewPlanId, setRenewPlanId] = useState('');
  const [renewAmount, setRenewAmount] = useState('');
  const [renewing, setRenewing] = useState(false);
  const [renewError, setRenewError] = useState('');

  const loadSubscriptionData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [subRes, payRes, plansRes] = await Promise.allSettled([
        subscriptionService.getMySubscription(),
        paymentService.getMyPayments({ page: 1, limit: 10 }),
        subscriptionService.getActivePlans(),
      ]);

      if (subRes.status === 'fulfilled') {
        const raw = subRes.value?.data?.data ?? subRes.value?.data ?? null;
        // Handle { current_subscription: {...}, history: [...] }, { subscription: {...} }, or direct object
        const candidateSub =
          raw?.current_subscription ||
          raw?.subscription ||
          (raw?.id || raw?.subscription_id || raw?.subscription_status || raw?.status ? raw : null);
        const candidateStatus = String(
          candidateSub?.subscription_status || candidateSub?.status || ''
        ).toLowerCase();
        const isAbandonedDraft =
          candidateStatus === 'created' && Number(candidateSub?.paid_cycles ?? candidateSub?.paid_count ?? 0) === 0;
        setSubscription(isAbandonedDraft ? null : candidateSub);

        if (Array.isArray(raw?.payments || raw?.payment_history)) {
          setRecentPayments(raw.payments || raw.payment_history);
        }
      } else {
        const status = subRes.reason?.response?.status;
        if (status === 404) {
          setSubscription(null);
        } else {
          setError(await extractApiError(subRes.reason, 'Failed to load subscription details.'));
        }
      }

      if (payRes.status === 'fulfilled') {
        const { items } = extractListAndPagination(payRes.value.data, ['payments', 'transactions']);
        setRecentPayments((prev) => (prev.length > 0 ? prev : items));
      }

      if (plansRes.status === 'fulfilled') {
        const { items } = extractListAndPagination(plansRes.value.data, ['plans', 'subscription_plans']);
        setPlans(items.filter((p) => p.is_active !== false));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubscriptionData();
  }, [loadSubscriptionData]);

  const handleOpenCancelModal = () => {
    setCancelAtCycleEnd(false);
    setCancelReason('User requested cancellation');
    setCancelConfirmed(false);
    setCancelError('');
    setCancelModalOpen(true);
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelConfirmed) {
      setCancelError('Please confirm that you want to cancel this subscription.');
      return;
    }

    const subId = subscription?.id || subscription?.subscription_id;
    if (!subId) {
      setCancelError('Missing subscription identifier.');
      return;
    }

    setCancelling(true);
    setCancelError('');
    try {
      await subscriptionService.cancelSubscription({
        subscription_id: subId,
        cancel_at_cycle_end: cancelAtCycleEnd,
        reason: cancelReason || 'User requested cancellation',
      });

      emitPaymentNotification({
        eventType: 'subscription_cancelled',
        title: 'Subscription Cancelled',
        message: cancelAtCycleEnd
          ? 'Your subscription is scheduled to cancel at the end of the current billing cycle.'
          : 'Your subscription has been cancelled immediately.',
        severity: 'warning',
      });

      setCancelModalOpen(false);
      await loadSubscriptionData();
      userAPI
        .getProfile()
        .then((res) => {
          const p = res.data?.data || res.data?.user || res.data;
          if (p) updateUser(p);
        })
        .catch(() => {});
    } catch (err) {
      setCancelError(await extractApiError(err, 'Failed to cancel subscription.'));
    } finally {
      setCancelling(false);
    }
  };

  const handleOpenRenewModal = () => {
    const currentPlanId =
      subscription?.subscription_plan_id ||
      subscription?.plan_id ||
      subscription?.plan?.id ||
      plans[0]?.id ||
      '';
    const matchedPlan = plans.find((p) => (p.id || p._id) === currentPlanId) || plans[0];
    setRenewPlanId(currentPlanId);
    setRenewAmount(
      String(
        subscription?.subscribed_amount ??
          subscription?.plan_amount ??
          subscription?.amount ??
          matchedPlan?.amount ??
          matchedPlan?.min_amount ??
          1
      )
    );
    setRenewError('');
    setRenewModalOpen(true);
  };

  const handleConfirmRenew = async (e) => {
    e.preventDefault();
    if (!renewPlanId) {
      setRenewError('Please select a subscription plan to renew.');
      return;
    }

    const selectedRenewPlan = plans.find((p) => (p.id || p._id) === renewPlanId);
    const minAmt = Number(selectedRenewPlan?.min_amount || 1);
    const numericRenewAmt = selectedRenewPlan?.allow_custom_amount
      ? Number(renewAmount)
      : Number(selectedRenewPlan?.amount ?? renewAmount ?? 0);

    if (selectedRenewPlan?.allow_custom_amount && (!Number.isFinite(numericRenewAmt) || numericRenewAmt < minAmt)) {
      setRenewError(`Minimum amount for this plan is ${formatINR(minAmt)}.`);
      return;
    }

    setRenewing(true);
    setRenewError('');
    try {
      const res = await subscriptionService.renewSubscription({
        subscription_plan_id: renewPlanId,
        amount: numericRenewAmt > 0 ? numericRenewAmt : undefined,
      });

      const data = res.data?.data || res.data || {};
      const razorpaySubId = data.subscription_id || data.razorpay_subscription_id;
      const orderId = data.order_id || data.razorpay_order_id;
      const publicKey = resolveRazorpayPublicKey(data);

      // If backend creates a fresh Razorpay checkout session for renewal, complete Checkout + Verify
      if (razorpaySubId && publicKey) {
        const rzpRes = await openRazorpayCheckout({
          key: publicKey,
          subscriptionId: razorpaySubId,
          currency: data.currency || 'INR',
          name: 'Help-It NGO · RescuePulse',
          description: 'Subscription Renewal',
          prefill: {
            name: user?.name || '',
            email: user?.email || '',
            contact: user?.phone || '',
          },
        });

        await subscriptionService.verifySubscription({
          razorpay_payment_id: rzpRes.razorpay_payment_id,
          razorpay_subscription_id: rzpRes.razorpay_subscription_id || razorpaySubId,
          razorpay_signature: rzpRes.razorpay_signature,
        });
      } else if (orderId && publicKey) {
        const rzpRes = await openRazorpayCheckout({
          key: publicKey,
          orderId,
          amount: data.amount_paise || data.amount,
          currency: data.currency || 'INR',
          name: 'Help-It NGO · RescuePulse',
          description: 'Subscription Renewal',
          prefill: {
            name: user?.name || '',
            email: user?.email || '',
            contact: user?.phone || '',
          },
        });

        await paymentService.verifyPaymentOrder({
          razorpay_order_id: rzpRes.razorpay_order_id || orderId,
          razorpay_payment_id: rzpRes.razorpay_payment_id,
          razorpay_signature: rzpRes.razorpay_signature,
        });
      }

      emitPaymentNotification({
        eventType: 'subscription_renewed',
        title: 'Subscription Renewed',
        message: 'Your NGO care subscription renewal has been processed.',
        severity: 'success',
      });

      setRenewModalOpen(false);
      await loadSubscriptionData();
    } catch (err) {
      if (err?.isCancelled) {
        setRenewError('Checkout was cancelled before completing renewal payment.');
      } else {
        setRenewError(await extractApiError(err, 'Failed to renew subscription.'));
      }
    } finally {
      setRenewing(false);
    }
  };

  const rawSubStatus = subscription?.subscription_status || subscription?.status;
  const statusMeta = getStatusMeta(rawSubStatus);
  const subStatusKey = statusMeta.key;
  const canCancel = ['active', 'pending', 'authenticated', 'halted', 'created'].includes(subStatusKey);

  const planObj = subscription?.plan || subscription?.subscription_plan || {};
  const planName =
    subscription?.plan_name || planObj.plan_name || planObj.name || 'Care Subscription';
  const planAmount =
    subscription?.subscribed_amount ??
    subscription?.plan_amount ??
    subscription?.amount ??
    planObj.amount ??
    0;
  const planCurrency = subscription?.currency || planObj.currency || 'INR';
  const completedCycles = subscription?.paid_cycles ?? subscription?.paid_count;
  const remainingCycles =
    subscription?.remaining_count !== undefined
      ? subscription.remaining_count
      : subscription?.total_cycles && completedCycles !== undefined
        ? Math.max(0, Number(subscription.total_cycles) - Number(completedCycles))
        : undefined;

  const startDate =
    subscription?.start_date ||
    subscription?.started_at ||
    subscription?.current_start ||
    subscription?.created_at;
  const nextBillingDate =
    subscription?.next_billing_date ||
    subscription?.charge_at ||
    subscription?.renewal_date ||
    subscription?.current_end;
  const expiryDate =
    subscription?.expiry_date ||
    subscription?.end_date ||
    subscription?.ended_at ||
    subscription?.expires_at;

  return (
    <AppLayout onOpenSos={() => navigate('/feed')}>
      <div className="space-y-6 pb-10">
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl p-6 border border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#22171a] text-white flex items-center justify-center shrink-0">
              <Repeat className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-[#171717] tracking-tight">My Subscription</h1>
              <p className="text-xs text-[#525252] mt-0.5">
                Manage your active NGO membership, billing cycle, and renewals
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSubscriptionData}
              disabled={loading}
              className="px-3.5 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/10 text-[#171717] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/subscriptions')}
              className="px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>Browse Plans</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* ── Content ─────────────────────────────────────────────────────── */}
        {loading ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-black/8 space-y-3">
            <Loader2 className="w-7 h-7 text-[#22171a] animate-spin mx-auto" />
            <p className="text-xs font-medium text-[#525252]">Loading subscription status…</p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl p-10 text-center border border-rose-200 space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" strokeWidth={1.5} />
            <h3 className="text-sm font-semibold text-[#171717]">Unable to Load Subscription</h3>
            <p className="text-xs text-rose-700">{error}</p>
            <button
              type="button"
              onClick={loadSubscriptionData}
              className="px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Retry
            </button>
          </div>
        ) : !subscription ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-dashed border-black/15 space-y-3">
            <h3 className="text-base font-semibold text-[#171717]">No Active Subscription Found</h3>
            <p className="text-xs text-[#525252] max-w-md mx-auto">
              You don&apos;t have an active recurring care subscription yet. Pick a plan to support continuous animal rescues and veterinary care.
            </p>
            <button
              type="button"
              onClick={() => navigate('/subscriptions')}
              className="px-5 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Explore Subscription Plans →
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Active Subscription Card */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-black/8">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-semibold text-[#171717]">{planName}</h2>
                    {rawSubStatus && (
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-xs font-medium border ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    )}
                  </div>
                  {(planObj.duration || subscription.duration) && (
                    <p className="text-xs font-medium text-[#22171a]">
                      {formatPlanDuration(
                        subscription.duration || planObj.duration,
                        subscription.duration_unit || planObj.duration_unit
                      )}
                    </p>
                  )}
                  {(subscription.razorpay_subscription_id || subscription.subscription_id) && (
                    <p className="text-xs font-mono text-[#737373]">
                      Razorpay ID:{' '}
                      {subscription.razorpay_subscription_id || subscription.subscription_id}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-xs font-medium text-[#525252]">
                    Plan Amount
                  </p>
                  <p className="font-mono tabular-nums text-3xl font-semibold text-[#22171a]">
                    {formatINR(planAmount, planCurrency)}
                  </p>
                </div>
              </div>

              {/* Billing Dates Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#FAFAFA] border border-black/8">
                  <p className="text-xs font-medium text-[#525252] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.5} />
                    <span>Start Date</span>
                  </p>
                  <p className="font-mono tabular-nums text-sm font-semibold text-[#171717] mt-1">
                    {formatDate(startDate)}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FAFAFA] border border-black/8">
                  <p className="text-xs font-medium text-[#525252] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#9e4760]" strokeWidth={1.5} />
                    <span>Next Billing Date</span>
                  </p>
                  <p className="font-mono tabular-nums text-sm font-semibold text-[#171717] mt-1">
                    {formatDate(nextBillingDate)}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FAFAFA] border border-black/8">
                  <p className="text-xs font-medium text-[#525252] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-rose-600" strokeWidth={1.5} />
                    <span>Expiry / End Date</span>
                  </p>
                  <p className="font-mono tabular-nums text-sm font-semibold text-[#171717] mt-1">
                    {formatDate(expiryDate)}
                  </p>
                </div>
              </div>

              {/* Renewal & Cycle Information */}
              {(completedCycles !== undefined ||
                subscription.total_cycles !== undefined ||
                subscription.cancel_at_cycle_end ||
                subscription.cancellation_reason ||
                subscription.cancelled_at) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(completedCycles !== undefined ||
                    subscription.total_cycles !== undefined) && (
                    <div className="p-4 rounded-xl bg-[#22171a]/5 border border-[#22171a]/15 text-xs space-y-1">
                      <p className="font-semibold text-[#22171a]">
                        Renewal Information
                      </p>
                      <p className="text-[#171717] font-medium font-mono tabular-nums">
                        Completed Cycles: {completedCycles ?? 0}
                        {subscription.total_cycles ? ` of ${subscription.total_cycles}` : ''}
                      </p>
                      {remainingCycles !== undefined && (
                        <p className="text-[#525252] font-mono tabular-nums">
                          Remaining Cycles: {remainingCycles}
                        </p>
                      )}
                    </div>
                  )}

                  {(subscription.cancel_at_cycle_end ||
                    subscription.cancellation_reason ||
                    subscription.cancelled_at) && (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                      <p className="font-semibold text-amber-900">
                        Cancellation Information
                      </p>
                      {subscription.cancel_at_cycle_end && (
                        <p className="text-amber-900 font-medium">
                          Scheduled to cancel at current billing cycle end.
                        </p>
                      )}
                      {subscription.cancelled_at && (
                        <p className="text-amber-800">
                          Cancelled on {formatDateTime(subscription.cancelled_at)}
                        </p>
                      )}
                      {subscription.cancellation_reason && (
                        <p className="text-amber-800">
                          Reason: {subscription.cancellation_reason}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleOpenRenewModal}
                  className="px-4 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                  <span>Renew or Switch Plan</span>
                </button>

                {canCancel && (
                  <button
                    type="button"
                    onClick={handleOpenCancelModal}
                    className="px-4 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-medium flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <XCircle className="w-4 h-4" strokeWidth={1.5} />
                    <span>Cancel Subscription</span>
                  </button>
                )}
              </div>
            </div>

            {/* Recent Payments History */}
            <div className="bg-white rounded-2xl p-6 border border-black/8 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-[#171717] flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#22171a]" strokeWidth={1.5} />
                    <span>Recent Payment History</span>
                  </h3>
                  <p className="text-xs text-[#525252]">
                    Transactions & downloadable receipts/invoices
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/payments')}
                  className="text-xs font-semibold text-[#22171a] hover:underline cursor-pointer"
                >
                  View All Payments →
                </button>
              </div>

              {recentPayments.length === 0 ? (
                <p className="text-xs text-[#525252] py-6 text-center bg-[#FAFAFA] rounded-xl border border-dashed border-black/15">
                  No subscription payment records available yet.
                </p>
              ) : (
                <div className="divide-y divide-black/8">
                  {recentPayments.slice(0, 5).map((p, idx) => {
                    const st = getStatusMeta(p.payment_status || p.status);
                    return (
                      <div
                        key={p.id || p.razorpay_order_id || idx}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#171717] truncate">
                            {p.plan_name || p.description || planName}
                          </p>
                          <p className="text-xs text-[#737373] font-mono tabular-nums">
                            {p.razorpay_order_id || p.razorpay_subscription_id || p.id} ·{' '}
                            {formatDate(p.payment_date || p.paid_at || p.created_at)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-mono tabular-nums font-semibold text-[#22171a]">
                            {formatINR(p.amount, p.currency)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${st.className}`}
                          >
                            {st.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Cancel Subscription Confirmation Modal ─────────────────────────── */}
      {cancelModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !cancelling && setCancelModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-black/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/8 mb-4">
              <h3 className="text-base font-semibold text-rose-700 flex items-center gap-2">
                <XCircle className="w-5 h-5" strokeWidth={1.5} />
                <span>Cancel Subscription</span>
              </h3>
              <button
                type="button"
                onClick={() => !cancelling && setCancelModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-black/10 text-[#525252] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#525252]">
                  Cancellation Timing
                </label>
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAFAFA] border border-black/8 cursor-pointer">
                  <input
                    type="radio"
                    name="cancelTiming"
                    checked={!cancelAtCycleEnd}
                    onChange={() => setCancelAtCycleEnd(false)}
                    className="mt-0.5 accent-[#22171a]"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-[#171717]">Cancel Immediately</p>
                    <p className="text-[#525252]">Stops future billing and ends subscription now.</p>
                  </div>
                </label>
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAFAFA] border border-black/8 cursor-pointer">
                  <input
                    type="radio"
                    name="cancelTiming"
                    checked={cancelAtCycleEnd}
                    onChange={() => setCancelAtCycleEnd(true)}
                    className="mt-0.5 accent-[#22171a]"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-[#171717]">Cancel at Billing Cycle End</p>
                    <p className="text-[#525252]">
                      Keep benefits active until the current paid cycle ends.
                    </p>
                  </div>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525252] mb-1">
                  Cancellation Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Please tell us why you're cancelling…"
                  className="w-full text-xs px-3.5 py-2.5 bg-white border border-black/12 rounded-lg outline-none focus:border-[#22171a]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#171717] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cancelConfirmed}
                  onChange={(e) => setCancelConfirmed(e.target.checked)}
                  className="w-4 h-4 accent-rose-600 rounded"
                />
                <span>I confirm I want to cancel this subscription.</span>
              </label>

              {cancelError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg font-medium">
                  {cancelError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => setCancelModalOpen(false)}
                  className="flex-1 py-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/10 text-[#525252] text-xs font-medium cursor-pointer transition-colors"
                >
                  Keep Subscription
                </button>
                <button
                  type="submit"
                  disabled={cancelling || !cancelConfirmed}
                  className="flex-1 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  {cancelling ? 'Cancelling…' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Renew / Switch Plan Modal ──────────────────────────────────────── */}
      {renewModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !renewing && setRenewModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-black/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/8 mb-4">
              <h3 className="text-base font-semibold text-[#171717] flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[#22171a]" strokeWidth={1.5} />
                <span>Renew or Switch Plan</span>
              </h3>
              <button
                type="button"
                onClick={() => !renewing && setRenewModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-black/10 text-[#525252] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleConfirmRenew} className="space-y-4">
              {plans.length === 0 ? (
                <p className="text-xs text-[#525252] bg-[#FAFAFA] p-3 rounded-lg border border-black/8">
                  No active plans returned by backend to select.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {plans.map((p) => {
                    const pid = p.id || p._id;
                    const selected = renewPlanId === pid;
                    return (
                      <label
                        key={pid}
                        className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#22171a]/8 border-[#22171a]'
                            : 'bg-[#FAFAFA] border-black/8 hover:border-black/20'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="renewPlan"
                            checked={selected}
                            onChange={() => {
                              setRenewPlanId(pid);
                              setRenewAmount(String(p.amount ?? p.min_amount ?? 1));
                            }}
                            className="accent-[#22171a]"
                          />
                          <div>
                            <p className="text-xs font-semibold text-[#171717]">
                              {p.plan_name || p.name}
                            </p>
                            <p className="text-xs text-[#525252]">
                              {formatPlanDuration(p.duration, p.duration_unit)}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-semibold text-[#22171a]">
                          {formatINR(p.amount, p.currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {(() => {
                const activeRenewPlan = plans.find((p) => (p.id || p._id) === renewPlanId);
                if (!activeRenewPlan) return null;
                const hasSuggested =
                  Array.isArray(activeRenewPlan.suggested_amounts) &&
                  activeRenewPlan.suggested_amounts.length > 0;
                if (!activeRenewPlan.allow_custom_amount && !hasSuggested) return null;
                return (
                  <div className="space-y-2 pt-1">
                    {hasSuggested && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeRenewPlan.suggested_amounts.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setRenewAmount(String(amt))}
                            className={`px-2.5 py-1 rounded-lg font-mono tabular-nums text-xs font-medium cursor-pointer transition-colors ${
                              Number(renewAmount) === Number(amt)
                                ? 'bg-[#22171a] text-white'
                                : 'bg-[#FAFAFA] text-[#171717] border border-black/8'
                            }`}
                          >
                            {formatINR(amt, activeRenewPlan.currency)}
                          </button>
                        ))}
                      </div>
                    )}
                    {activeRenewPlan.allow_custom_amount && (
                      <div>
                        <label className="block text-xs font-medium text-[#525252] mb-1">
                          Renewal Amount (₹{activeRenewPlan.min_amount ? ` min ${activeRenewPlan.min_amount}` : ''})
                        </label>
                        <input
                          type="number"
                          min={Number(activeRenewPlan.min_amount || 1)}
                          value={renewAmount}
                          onChange={(e) => setRenewAmount(e.target.value)}
                          className="w-full text-xs font-mono tabular-nums font-semibold px-3 py-2 bg-white border border-black/12 rounded-lg outline-none focus:border-[#22171a]"
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              {renewError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg font-medium">
                  {renewError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={renewing}
                  onClick={() => setRenewModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/10 text-[#525252] text-xs font-medium cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={renewing || !renewPlanId}
                  className="flex-1 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-2 transition-colors"
                >
                  {renewing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Processing Renewal…</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" strokeWidth={1.5} />
                      <span>Confirm Renewal</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
