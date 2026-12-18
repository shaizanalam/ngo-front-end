import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Repeat,
  CheckCircle2,
  ShieldCheck,
  Clock,
  RefreshCw,
  CreditCard,
  Loader2,
  AlertCircle,
  ArrowRight,
  X,
  Calendar,
  Heart,
  Receipt,
} from 'lucide-react';
import useAuthStore from '@/store/authStore';
import { userAPI } from '@/services/api';
import subscriptionService from '@/services/subscriptionService';
import paymentService from '@/services/paymentService';
import { openRazorpayCheckout, resolveRazorpayPublicKey } from '@/services/razorpayService';
import { AppLayout } from '@/components/layout/AppLayout';
import {
  formatINR,
  formatPlanDuration,
  getStatusMeta,
  extractApiError,
  extractListAndPagination,
  emitPaymentNotification,
} from '@/utils/paymentUtils';

const EXPECTED_DURATIONS = [
  { label: 'Monthly (1 Month)', months: 1 },
  { label: '3 Months Plan', months: 3 },
  { label: '6 Months Plan', months: 6 },
  { label: 'Yearly (12 Months)', months: 12 },
];

const parseBenefits = (benefits) => {
  if (Array.isArray(benefits)) return benefits.filter(Boolean);
  if (typeof benefits === 'string') {
    try {
      const parsed = JSON.parse(benefits);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {
      return benefits
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
};

const getDurationInMonths = (plan) => {
  const duration = Number(plan?.duration || 1);
  const unit = String(plan?.duration_unit || 'month').toLowerCase();
  if (unit.startsWith('year')) return duration * 12;
  if (unit.startsWith('month')) return duration;
  return null;
};

export default function SubscriptionPlansPage() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuthStore();

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [billingFilter, setBillingFilter] = useState('all'); // 'all' | 'recurring' | 'one_time'

  // Checkout Modal State
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [checkoutAmount, setCheckoutAmount] = useState(100);
  const [totalCycles, setTotalCycles] = useState(12);
  const [checkoutStep, setCheckoutStep] = useState('summary'); // 'summary' | 'creating' | 'verifying' | 'success' | 'error'
  const [checkoutError, setCheckoutError] = useState('');
  const [verifiedResult, setVerifiedResult] = useState(null);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await subscriptionService.getActivePlans();
      const { items } = extractListAndPagination(res.data, ['plans', 'subscription_plans']);
      setPlans(items);
    } catch (err) {
      setError(await extractApiError(err, 'Failed to load subscription plans.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const activePlans = useMemo(() => {
    return plans
      .filter((p) => p.is_active !== false)
      .filter((p) => {
        if (billingFilter === 'all') return true;
        const mode = String(p.billing_mode || 'recurring').toLowerCase();
        if (billingFilter === 'one_time') return mode === 'one_time' || mode === 'one-time';
        return mode === 'recurring';
      });
  }, [plans, billingFilter]);

  // Identify any standard durations missing from the live backend catalog (do NOT fabricate them)
  const missingStandardDurations = useMemo(() => {
    if (plans.length === 0) return [];
    const presentMonths = new Set(plans.map(getDurationInMonths).filter(Boolean));
    return EXPECTED_DURATIONS.filter((d) => !presentMonths.has(d.months));
  }, [plans]);

  const openCheckoutModal = (plan) => {
    const defaultAmt = Number(plan?.amount || plan?.min_amount || 1);
    setSelectedPlan(plan);
    setCheckoutAmount(defaultAmt);
    setTotalCycles(12);
    setCheckoutStep('summary');
    setCheckoutError('');
    setVerifiedResult(null);
  };

  const closeCheckoutModal = () => {
    if (checkoutStep === 'creating' || checkoutStep === 'verifying') return;
    setSelectedPlan(null);
  };

  const handleConfirmCheckout = async () => {
    if (!selectedPlan) return;
    const planId = selectedPlan.id || selectedPlan._id;
    const minAmt = Number(selectedPlan.min_amount || 1);
    const allowsCustom = Boolean(selectedPlan.allow_custom_amount);
    const amount = allowsCustom ? Number(checkoutAmount) : Number(selectedPlan.amount || 0);
    const billingMode = String(selectedPlan.billing_mode || 'recurring').toLowerCase();
    const isOneTime = billingMode === 'one_time' || billingMode === 'one-time';

    if (!Number.isFinite(amount) || amount < minAmt) {
      setCheckoutError(`Minimum subscription amount for this plan is ${formatINR(minAmt)}.`);
      return;
    }

    setCheckoutError('');
    setCheckoutStep('creating');

    try {
      emitPaymentNotification({
        eventType: 'payment_initiated',
        title: 'Payment Initiated',
        message: `Starting checkout for "${selectedPlan.plan_name || selectedPlan.name}" (${formatINR(amount)}).`,
        severity: 'info',
        persist: false,
      });

      if (isOneTime) {
        // One-Time Plan Flow: POST /payments/create -> Razorpay -> POST /payments/verify
        const createRes = await paymentService.createPaymentOrder({
          subscription_plan_id: planId,
          amount,
          payment_type: 'one_time_plan',
        });
        const data = createRes.data?.data || createRes.data || {};
        const orderId = data.order_id || data.razorpay_order_id || data.id;
        const publicKey = resolveRazorpayPublicKey(data);

        if (!orderId) {
          throw new Error('Could not start payment order. Please try again.');
        }

        const rzpRes = await openRazorpayCheckout({
          key: publicKey,
          orderId,
          amount: data.amount_paise || data.amount,
          currency: data.currency || 'INR',
          name: 'Help-It NGO · RescuePulse',
          description: selectedPlan.plan_name || selectedPlan.name || 'Support Plan',
          prefill: {
            name: user?.name || '',
            email: user?.email || '',
            contact: user?.phone || '',
          },
          notes: {
            plan_id: planId,
            payment_type: 'one_time_plan',
          },
        });

        setCheckoutStep('verifying');
        const verifyRes = await paymentService.verifyPaymentOrder({
          razorpay_order_id: rzpRes.razorpay_order_id || orderId,
          razorpay_payment_id: rzpRes.razorpay_payment_id,
          razorpay_signature: rzpRes.razorpay_signature,
        });

        if (verifyRes.data?.success === false) {
          throw new Error(verifyRes.data?.message || 'Payment signature verification failed.');
        }

        const verifyData = verifyRes.data?.data || verifyRes.data || {};
        setVerifiedResult({
          planName: selectedPlan.plan_name || selectedPlan.name,
          amount,
          paymentId: rzpRes.razorpay_payment_id,
          subscriptionId: null,
          orderId: rzpRes.razorpay_order_id || orderId,
          status: verifyData.status || 'captured',
        });
        setCheckoutStep('success');

        emitPaymentNotification({
          eventType: 'payment_success',
          title: 'Payment Verified & Activated',
          message: `Your payment of ${formatINR(amount)} for ${selectedPlan.plan_name || selectedPlan.name} is verified.`,
          severity: 'success',
        });
      } else {
        // Recurring Subscription Flow: POST /subscriptions/create -> Razorpay -> POST /subscriptions/verify
        const createRes = await subscriptionService.createSubscription({
          subscription_plan_id: planId,
          amount,
          total_cycles: Number(totalCycles || 12),
        });
        const data = createRes.data?.data || createRes.data || {};
        const razorpaySubId =
          data.subscription_id || data.razorpay_subscription_id || data.id;
        const publicKey = resolveRazorpayPublicKey(data);

        if (!razorpaySubId) {
          throw new Error('Could not start subscription checkout. Please try again.');
        }

        const rzpRes = await openRazorpayCheckout({
          key: publicKey,
          subscriptionId: razorpaySubId,
          currency: data.currency || 'INR',
          name: 'Help-It NGO · RescuePulse',
          description: `${selectedPlan.plan_name || selectedPlan.name} (${formatPlanDuration(
            selectedPlan.duration,
            selectedPlan.duration_unit
          )})`,
          prefill: {
            name: user?.name || '',
            email: user?.email || '',
            contact: user?.phone || '',
          },
          notes: {
            plan_id: planId,
            local_subscription_id: data.local_subscription_id || '',
          },
        });

        setCheckoutStep('verifying');
        const verifyRes = await subscriptionService.verifySubscription({
          razorpay_payment_id: rzpRes.razorpay_payment_id,
          razorpay_subscription_id: rzpRes.razorpay_subscription_id || razorpaySubId,
          razorpay_signature: rzpRes.razorpay_signature,
        });

        if (verifyRes.data?.success === false) {
          throw new Error(verifyRes.data?.message || 'Subscription verification failed.');
        }

        const verifyData = verifyRes.data?.data || verifyRes.data || {};
        setVerifiedResult({
          planName: selectedPlan.plan_name || selectedPlan.name,
          amount,
          paymentId: rzpRes.razorpay_payment_id,
          subscriptionId: rzpRes.razorpay_subscription_id || razorpaySubId,
          status: verifyData.status || 'active',
        });
        setCheckoutStep('success');

        emitPaymentNotification({
          eventType: 'subscription_activated',
          title: 'Subscription Activated',
          message: `Welcome! Your "${selectedPlan.plan_name || selectedPlan.name}" subscription is now verified.`,
          severity: 'success',
        });
      }

      // Refresh subscription & user profile in background
      subscriptionService.getMySubscription().catch(() => {});
      userAPI
        .getProfile()
        .then((res) => {
          const p = res.data?.data || res.data?.user || res.data;
          if (p) updateUser(p);
        })
        .catch(() => {});
    } catch (err) {
      if (err?.isCancelled) {
        setCheckoutStep('summary');
        setCheckoutError('Checkout was cancelled before payment completion.');
        return;
      }

      const msg = await extractApiError(err, 'Subscription checkout failed.');
      setCheckoutError(msg);
      setCheckoutStep('error');

      emitPaymentNotification({
        eventType: 'payment_failed',
        title: 'Payment Failed',
        message: msg,
        severity: 'error',
      });
    }
  };

  return (
    <AppLayout onOpenSos={() => navigate('/feed')}>
      <div className="space-y-6 pb-10">
        {/* ── Hero Header ─────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-black/8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22171a]">
                <Repeat className="w-3.5 h-3.5 text-[#9e4760]" strokeWidth={1.5} />
                <span>Help-It NGO Care Membership</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#171717] tracking-tight">
                Sustaining Street Animal Rescues Together
              </h1>
              <p className="text-xs sm:text-sm text-[#525252] leading-relaxed">
                Choose an active care plan to fund emergency ambulances, surgeries, and shelter nutrition. Every contribution is verified and tracked on our audited ledger.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/my-subscription')}
                className="px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Calendar className="w-4 h-4" strokeWidth={1.5} />
                <span>My Subscription</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/payments')}
                className="px-4 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#171717] border border-black/10 text-xs font-medium flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Receipt className="w-4 h-4 text-[#22171a]" strokeWidth={1.5} />
                <span>My Payments</span>
              </button>
            </div>
          </div>

          {/* Filter & Refresh Controls */}
          <div className="mt-6 pt-4 border-t border-black/8 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-[#FAFAFA] p-1 rounded-lg border border-black/8">
              {[
                { id: 'all', label: 'All Active Plans' },
                { id: 'recurring', label: 'Recurring Plans' },
                { id: 'one_time', label: 'One-Time Plans' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBillingFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    billingFilter === tab.id
                      ? 'bg-[#22171a] text-white font-semibold'
                      : 'text-[#525252] hover:text-[#171717]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={fetchPlans}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#525252] border border-black/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              <span>Refresh Plans</span>
            </button>
          </div>
        </div>

        {/* ── Loading Skeletons ────────────────────────────────────────────── */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl p-6 border border-black/8 space-y-4"
              >
                <div className="h-4 w-24 bg-[#F4F4F5] rounded-md" />
                <div className="h-7 w-40 bg-[#F4F4F5] rounded-lg" />
                <div className="h-10 w-28 bg-[#F4F4F5] rounded-lg" />
                <div className="space-y-2 pt-2">
                  <div className="h-3 w-full bg-[#FAFAFA] rounded" />
                  <div className="h-3 w-5/6 bg-[#FAFAFA] rounded" />
                  <div className="h-3 w-2/3 bg-[#FAFAFA] rounded" />
                </div>
                <div className="h-10 w-full bg-[#F4F4F5] rounded-lg mt-4" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl p-10 text-center border border-rose-200 space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" strokeWidth={1.5} />
            <h3 className="text-base font-semibold text-[#171717]">Could Not Load Plans</h3>
            <p className="text-xs text-rose-700 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={fetchPlans}
              className="px-5 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Try Again
            </button>
          </div>
        ) : activePlans.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-dashed border-black/15 space-y-3">
            <h3 className="text-base font-semibold text-[#171717]">
              No Active Subscription Plans Available
            </h3>
            <p className="text-xs text-[#525252] max-w-md mx-auto">
              There are currently no active subscription plans configured in the backend for this filter. Please check back soon or make a one-time donation from the Rescue Feed.
            </p>
            <button
              type="button"
              onClick={() => navigate('/funded-rescues')}
              className="px-5 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Make a One-Time Donation
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {activePlans.map((plan) => {
                const planId = plan.id || plan._id;
                const planName = plan.plan_name || plan.name || 'Care Plan';
                const amount = Number(plan.amount || 0);
                const benefits = parseBenefits(plan.benefits);
                const billingMode = String(plan.billing_mode || 'recurring').toLowerCase();
                const isOneTime = billingMode === 'one_time' || billingMode === 'one-time';
                const statusMeta = getStatusMeta(plan.is_active === false ? 'inactive' : 'active');
                const belowMin = amount < 1;

                return (
                  <div
                    key={planId}
                    className="bg-white rounded-2xl p-6 border border-black/8 hover:border-black/20 transition-colors flex flex-col justify-between relative overflow-hidden"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#FAFAFA] text-[#525252] border border-black/8 text-[11px] font-medium">
                          {isOneTime ? 'One-Time Care' : 'Recurring Care'}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium border ${statusMeta.className}`}
                        >
                          {plan.is_active === false ? 'Inactive' : 'Active'}
                        </span>
                      </div>

                      <h2 className="text-lg font-semibold text-[#171717] leading-snug">{planName}</h2>
                      <p className="text-xs font-medium text-[#22171a] mt-0.5 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#9e4760]" strokeWidth={1.5} />
                        <span>{formatPlanDuration(plan.duration, plan.duration_unit)}</span>
                      </p>

                      <div className="mt-4 pb-4 border-b border-black/8 flex items-baseline gap-1.5">
                        <span className="font-mono tabular-nums text-3xl font-semibold text-[#171717] tracking-tight">
                          {formatINR(amount, plan.currency)}
                        </span>
                        <span className="text-xs text-[#737373]">
                          /{' '}
                          {Number(plan.duration || 1) === 1
                            ? plan.duration_unit || 'month'
                            : `${plan.duration} ${plan.duration_unit || 'months'}`}
                        </span>
                      </div>

                      {plan.description && (
                        <p className="text-xs text-[#525252] leading-relaxed mt-4">
                          {plan.description}
                        </p>
                      )}

                      {benefits.length > 0 && (
                        <ul className="mt-4 space-y-2">
                          {benefits.map((b, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-[#171717]">
                              <CheckCircle2 className="w-4 h-4 text-[#22171a] shrink-0 mt-0.5" strokeWidth={1.5} />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="pt-6 mt-4">
                      {belowMin && (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 mb-2 font-medium">
                          Subscription amount must be at least ₹1.
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={plan.is_active === false || belowMin}
                        onClick={() => openCheckoutModal(plan)}
                        className="w-full py-2.5 px-4 rounded-lg bg-[#22171a] hover:bg-[#2a181c] disabled:opacity-50 text-white text-xs font-semibold transition-colors active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Heart className="w-4 h-4 fill-white/20" strokeWidth={1.5} />
                        <span>{isOneTime ? 'Contribute Now' : 'Subscribe Now'}</span>
                        <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {missingStandardDurations.length > 0 && (
              <div className="p-4 rounded-xl bg-white border border-black/8 text-xs text-[#525252] flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#22171a] shrink-0 mt-0.5" strokeWidth={1.5} />
                <div>
                  <span className="font-semibold text-[#171717]">Catalog Notice: </span>
                  The following recommended NGO plan durations are not currently published by the backend:{' '}
                  <span className="font-medium text-[#171717]">
                    {missingStandardDurations.map((d) => d.label).join(', ')}
                  </span>
                  . Admins can create and sync them from the Admin Dashboard.
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Subscription Checkout Summary Modal ─────────────────────────────── */}
      {selectedPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={closeCheckoutModal}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-black/10 relative max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/8 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#22171a] text-white flex items-center justify-center">
                  <CreditCard className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#171717]">Subscription Checkout Summary</h3>
                  <p className="text-xs text-[#525252]">
                    Direct Animal Care Plan
                  </p>
                </div>
              </div>
              {checkoutStep !== 'creating' && checkoutStep !== 'verifying' && (
                <button
                  type="button"
                  onClick={closeCheckoutModal}
                  className="w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-black/10 text-[#525252] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
            </div>

            {checkoutStep === 'verifying' ? (
              <div className="py-10 text-center space-y-3">
                <Loader2 className="w-8 h-8 text-[#22171a] animate-spin mx-auto" />
                <h4 className="text-sm font-semibold text-[#171717]">Confirming Payment…</h4>
                <p className="text-xs text-[#525252]">
                  Please keep this window open until your plan activates.
                </p>
              </div>
            ) : checkoutStep === 'success' ? (
              <div className="py-4 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-[#22171a]/10 text-[#22171a] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
                </div>
                <div>
                  <h4 className="text-base font-semibold text-[#171717]">
                    Payment Verified
                  </h4>
                  <p className="text-xs text-[#525252] mt-1">
                    <strong>{verifiedResult?.planName}</strong> (<span className="font-mono tabular-nums">{formatINR(verifiedResult?.amount)}</span>) has been confirmed by our server.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-black/8 text-left text-xs space-y-1.5">
                  {verifiedResult?.subscriptionId && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#525252] font-medium">Subscription ID</span>
                      <span className="font-mono font-semibold text-[#171717] truncate">
                        {verifiedResult.subscriptionId}
                      </span>
                    </div>
                  )}
                  {verifiedResult?.orderId && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#525252] font-medium">Order ID</span>
                      <span className="font-mono font-semibold text-[#171717] truncate">
                        {verifiedResult.orderId}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525252] font-medium">Verified Status</span>
                    <span className="font-semibold text-[#22171a]">
                      {getStatusMeta(verifiedResult?.status).label}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlan(null);
                      navigate('/my-subscription');
                    }}
                    className="flex-1 py-2.5 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    View My Subscription
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlan(null);
                      navigate('/payments');
                    }}
                    className="flex-1 py-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/10 text-[#171717] text-xs font-medium cursor-pointer transition-colors"
                  >
                    Payment History
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#FAFAFA] border border-black/8 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#171717]">
                      {selectedPlan.plan_name || selectedPlan.name}
                    </span>
                    <span className="font-mono tabular-nums text-base font-semibold text-[#22171a]">
                      {formatINR(
                        selectedPlan.allow_custom_amount ? checkoutAmount : selectedPlan.amount,
                        selectedPlan.currency
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-[#525252]">
                    {formatPlanDuration(selectedPlan.duration, selectedPlan.duration_unit)} ·{' '}
                    {String(selectedPlan.billing_mode || 'recurring').toLowerCase() === 'one_time'
                      ? 'One-Time Payment'
                      : 'Recurring Auto-Pay'}
                  </p>
                  {selectedPlan.description && (
                    <p className="text-xs text-[#525252] pt-2 border-t border-black/8">
                      {selectedPlan.description}
                    </p>
                  )}
                </div>

                {(selectedPlan.allow_custom_amount ||
                  (Array.isArray(selectedPlan.suggested_amounts) &&
                    selectedPlan.suggested_amounts.length > 0)) && (
                  <div className="space-y-2.5">
                    {Array.isArray(selectedPlan.suggested_amounts) &&
                      selectedPlan.suggested_amounts.length > 0 && (
                        <div>
                          <label className="block text-xs font-medium text-[#525252] mb-1.5">
                            Suggested Contribution Amounts
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {selectedPlan.suggested_amounts.map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setCheckoutAmount(Number(amt))}
                                className={`px-3 py-1.5 rounded-lg font-mono tabular-nums text-xs font-medium transition-colors cursor-pointer ${
                                  Number(checkoutAmount) === Number(amt)
                                    ? 'bg-[#22171a] text-white'
                                    : 'bg-[#FAFAFA] text-[#171717] border border-black/8 hover:bg-[#F4F4F5]'
                                }`}
                              >
                                {formatINR(amt, selectedPlan.currency)}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                    {selectedPlan.allow_custom_amount && (
                      <div>
                        <label className="block text-xs font-medium text-[#525252] mb-1">
                          Custom Amount (₹{selectedPlan.min_amount ? ` min ${selectedPlan.min_amount}` : ''})
                        </label>
                        <input
                          type="number"
                          min={Number(selectedPlan.min_amount || 1)}
                          step="1"
                          value={checkoutAmount}
                          onChange={(e) => setCheckoutAmount(e.target.value)}
                          className="w-full text-sm font-mono tabular-nums font-semibold px-3.5 py-2 bg-white border border-black/12 rounded-lg outline-none focus:border-[#22171a]"
                        />
                      </div>
                    )}
                  </div>
                )}

                {String(selectedPlan.billing_mode || 'recurring').toLowerCase() === 'recurring' && (
                  <div>
                    <label className="block text-xs font-medium text-[#525252] mb-1">
                      Total Billing Cycles
                    </label>
                    <select
                      value={totalCycles}
                      onChange={(e) => setTotalCycles(Number(e.target.value))}
                      className="w-full text-xs font-medium px-3.5 py-2 bg-white border border-black/12 rounded-lg outline-none focus:border-[#22171a]"
                    >
                      <option value={3}>3 Billing Cycles</option>
                      <option value={6}>6 Billing Cycles</option>
                      <option value={12}>12 Billing Cycles (Recommended)</option>
                      <option value={24}>24 Billing Cycles</option>
                    </select>
                  </div>
                )}

                <div className="p-3 rounded-lg bg-[#22171a]/5 border border-[#22171a]/15 text-xs text-[#525252] flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#22171a] shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span>
                    Your plan activates once payment confirmation completes.
                  </span>
                </div>

                {checkoutError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                    <span>{checkoutError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeCheckoutModal}
                    disabled={checkoutStep === 'creating'}
                    className="px-4 py-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/10 text-[#525252] text-xs font-medium cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmCheckout}
                    disabled={checkoutStep === 'creating'}
                    className="flex-1 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-2 transition-colors"
                  >
                    {checkoutStep === 'creating' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Processing…</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                        <span className="tabular-nums">
                          Confirm & Pay{' '}
                          {formatINR(
                            selectedPlan.allow_custom_amount ? checkoutAmount : selectedPlan.amount,
                            selectedPlan.currency
                          )}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
