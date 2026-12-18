import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Heart, ShieldCheck, Loader2, CheckCircle2, AlertCircle, Repeat, Download } from 'lucide-react';
import useAuthStore from '@/store/authStore';
import { userAPI } from '@/services/api';
import paymentService from '@/services/paymentService';
import { openRazorpayCheckout, resolveRazorpayPublicKey } from '@/services/razorpayService';
import {
  emitPaymentNotification,
  extractApiError,
  formatINR,
  getStatusMeta,
  parseFilenameFromHeader,
  triggerBlobDownload,
} from '@/utils/paymentUtils';
import { resolveMediaUrl, getAnimalFallbackImage } from '@/utils/mediaUrl';

/**
 * DonateModal — Checkout and donation flow for general & case-specific support,
 * plus first-time monthly pledge setup.
 */
export default function DonateModal({
  isOpen,
  onClose,
  initialAmount = '',
  initialRequestId = '',
  caseTitle = '',
  caseImage = '',
  animalType = '',
  onSuccess,
}) {
  const navigate = useNavigate();
  const { user, updateUser } = useAuthStore();

  const lockedRequestId = String(initialRequestId || '').trim();
  const isCaseSpecific = Boolean(lockedRequestId);
  const donationType = isCaseSpecific ? 'case_specific' : 'occasional';
  const casePreviewImage =
    resolveMediaUrl(caseImage) || caseImage || getAnimalFallbackImage(animalType, 0);

  const [amount, setAmount] = useState(initialAmount ? String(initialAmount) : '');
  const [step, setStep] = useState('form'); // 'form' | 'processing' | 'verifying' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [verifiedData, setVerifiedData] = useState(null);

  // First-time donor monthly pledge states
  const [isFirstTimeEligible, setIsFirstTimeEligible] = useState(false);
  const [wantMonthly, setWantMonthly] = useState(false);
  const [pledgeAmount, setPledgeAmount] = useState('');
  const [pledgeFieldError, setPledgeFieldError] = useState('');
  const [pledgeSaving, setPledgeSaving] = useState(false);
  const [pledgeSaved, setPledgeSaved] = useState(false);
  const [pledgeError, setPledgeError] = useState('');

  // Load input-switch-polyfill only in browsers without native <input type="checkbox" switch>
  useEffect(() => {
    if (typeof HTMLInputElement !== 'undefined' && !('switch' in HTMLInputElement.prototype)) {
      import('input-switch-polyfill').catch(() => {});
    }
  }, []);

  // Determine whether this user has zero successful prior donations
  useEffect(() => {
    if (!isOpen || !user?.id) return;
    let active = true;

    setAmount(initialAmount ? String(initialAmount) : '');
    setWantMonthly(false);
    setPledgeAmount('');
    setPledgeFieldError('');
    setPledgeSaved(false);
    setPledgeError('');

    if (user?.is_monthly_donor) {
      setIsFirstTimeEligible(false);
      return;
    }

    userAPI
      .getMyDonations({ page: 1, limit: 1 })
      .then((res) => {
        if (!active) return;
        const overview = res.data?.data?.overview || {};
        const count = Number(
          overview.total_transactions ?? overview.successful_transactions ?? 0
        );
        setIsFirstTimeEligible(count === 0);
      })
      .catch(() => {
        if (!active) return;
        setIsFirstTimeEligible(Number(user?.total_donated || 0) <= 0);
      });

    return () => {
      active = false;
    };
  }, [isOpen, user?.id, user?.is_monthly_donor, user?.total_donated, initialAmount, initialRequestId]);

  if (!isOpen) return null;

  const handleResetAndClose = () => {
    setStep('form');
    setErrorMsg('');
    setVerifiedData(null);
    setAmount('');
    setWantMonthly(false);
    setPledgeAmount('');
    setPledgeFieldError('');
    setPledgeSaved(false);
    setPledgeError('');
    onClose();
  };

  const handleDonationAmountChange = (val) => {
    setAmount(val);
  };

  const validatePledgeAmount = (rawVal) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num < 1) {
      return 'Enter a monthly pledge amount of at least ₹1.';
    }
    return '';
  };

  const saveMonthlyPledgePreference = async (numericPledge) => {
    setPledgeSaving(true);
    setPledgeError('');
    try {
      await userAPI.updateMonthlyPledge(true, numericPledge);
      updateUser({
        is_monthly_donor: true,
        monthly_pledge_amount: numericPledge,
      });
      setPledgeSaved(true);
      setIsFirstTimeEligible(false);
      return true;
    } catch (err) {
      setPledgeError(
        err.response?.data?.message || err.message || 'Could not save monthly pledge.'
      );
      return false;
    } finally {
      setPledgeSaving(false);
    }
  };

  const handleProceed = async (e) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 1) {
      setErrorMsg('Please enter a valid donation amount (minimum ₹1).');
      return;
    }

    if (isFirstTimeEligible && wantMonthly) {
      const pErr = validatePledgeAmount(pledgeAmount);
      if (pErr) {
        setPledgeFieldError(pErr);
        setErrorMsg(pErr);
        return;
      }
      setPledgeFieldError('');
    }

    setErrorMsg('');
    setStep('processing');

    try {
      emitPaymentNotification({
        eventType: 'payment_initiated',
        title: 'Donation Initiated',
        message: `Preparing payment for ${formatINR(numericAmount)} donation.`,
        severity: 'info',
        persist: false,
      });

      const orderRes = await paymentService.createDonationOrder({
        amount: numericAmount,
        donation_type: donationType,
        requestId: isCaseSpecific ? lockedRequestId : undefined,
      });

      const payload = orderRes.data?.data || orderRes.data || {};
      const orderId = payload.order_id || payload.razorpay_order_id || payload.id;
      const publicKey = resolveRazorpayPublicKey(payload);

      if (!orderId) {
        throw new Error('Could not create payment order. Please try again.');
      }

      const rzpResponse = await openRazorpayCheckout({
        key: publicKey,
        orderId,
        amount: payload.amount_paise || payload.amount,
        currency: payload.currency || 'INR',
        name: 'Help-It NGO · RescuePulse',
        description:
          isCaseSpecific
            ? `Case Support${caseTitle ? `: ${caseTitle}` : ''}`
            : 'Immediate Animal Care Fund',
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        notes: {
          donation_type: donationType,
          ...(isCaseSpecific ? { requestId: lockedRequestId } : {}),
        },
      });

      // Only mark success AFTER backend signature verification succeeds
      setStep('verifying');
      const verifyRes = await paymentService.verifyDonationPayment({
        razorpay_order_id: rzpResponse.razorpay_order_id || orderId,
        razorpay_payment_id: rzpResponse.razorpay_payment_id,
        razorpay_signature: rzpResponse.razorpay_signature,
      });

      if (verifyRes.data?.success === false) {
        throw new Error(verifyRes.data?.message || 'Donation payment verification failed.');
      }

      const verifyPayload = verifyRes.data?.data || verifyRes.data || {};
      const confirmedFirstDonation = Boolean(
        verifyPayload.is_first_donation ?? isFirstTimeEligible
      );

      // Save monthly pledge preference if toggled ON before checkout
      if (isFirstTimeEligible && wantMonthly) {
        await saveMonthlyPledgePreference(Number(pledgeAmount));
      }

      setVerifiedData({
        paymentId: rzpResponse.razorpay_payment_id,
        paymentRecordId: verifyPayload.payment_id || verifyPayload.donation_id || null,
        upiTransactionId: verifyPayload.upi_transaction_id || null,
        invoiceNumber: verifyPayload.invoice?.invoice_number || null,
        orderId: rzpResponse.razorpay_order_id || orderId,
        amount: numericAmount,
        serverStatus: verifyPayload.status || 'captured',
        isFirstDonation: confirmedFirstDonation,
      });
      setStep('success');

      emitPaymentNotification({
        eventType: 'payment_success',
        title: 'Donation Received',
        message: `Thank you! Your ${formatINR(numericAmount)} donation was received.`,
        severity: 'success',
      });

      // Refresh profile totals silently
      userAPI
        .getProfile()
        .then((res) => {
          const p = res.data?.data || res.data?.user || res.data;
          if (p) updateUser(p);
        })
        .catch(() => {});

      if (typeof onSuccess === 'function') {
        onSuccess(verifyPayload);
      }
    } catch (err) {
      if (err?.isCancelled) {
        setStep('form');
        setErrorMsg('Checkout was closed before completing payment.');
        return;
      }

      const message = await extractApiError(err, 'Donation could not be completed.');
      setErrorMsg(message);
      setStep('error');

      emitPaymentNotification({
        eventType: 'payment_failed',
        title: 'Donation Failed',
        message,
        severity: 'error',
      });
    }
  };

  const handleSavePostDonationPledge = async (e) => {
    e.preventDefault();
    if (!wantMonthly) return;
    const pErr = validatePledgeAmount(pledgeAmount);
    if (pErr) {
      setPledgeFieldError(pErr);
      return;
    }
    setPledgeFieldError('');
    await saveMonthlyPledgePreference(Number(pledgeAmount));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={step === 'processing' || step === 'verifying' ? undefined : handleResetAndClose}
    >
      <div
        className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-black/10 relative max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-black/8 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#22171a] text-white flex items-center justify-center">
              <Heart className="w-4 h-4 fill-[#e3f04a] text-[#e3f04a]" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#171717]">Immediate Recovery Care Fund</h3>
              <p className="text-xs text-[#525252]">
                Direct support for street animal care
              </p>
            </div>
          </div>
          {step !== 'processing' && step !== 'verifying' && (
            <button
              type="button"
              onClick={handleResetAndClose}
              className="w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-black/10 text-[#525252] flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Close"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {step === 'verifying' ? (
          <div className="py-10 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-[#22171a] animate-spin mx-auto" />
            <p className="text-sm font-semibold text-[#171717]">Confirming Payment…</p>
            <p className="text-xs text-[#525252]">
              Please keep this window open until confirmation finishes.
            </p>
          </div>
        ) : step === 'success' ? (
          <div className="py-4 space-y-4 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#22171a]/10 text-[#22171a] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
            </div>
            <div>
              <h4 className="text-base font-semibold text-[#171717]">Thank You for Your Donation</h4>
              <p className="text-xs text-[#525252] mt-1">
                Your donation of <strong className="font-mono tabular-nums">{formatINR(verifiedData?.amount)}</strong> has been recorded.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-black/8 text-left text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-[#525252] font-medium">Reference ID</span>
                <span className="font-mono font-semibold text-[#171717] break-all">{verifiedData?.orderId}</span>
              </div>
              {verifiedData?.upiTransactionId && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#525252] font-medium">UPI Transaction ID</span>
                  <span className="font-mono font-semibold text-[#171717] break-all">{verifiedData.upiTransactionId}</span>
                </div>
              )}
              {verifiedData?.invoiceNumber && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#525252] font-medium">Invoice Number</span>
                  <span className="font-mono font-semibold text-[#22171a]">{verifiedData.invoiceNumber}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-[#525252] font-medium">Status</span>
                <span className="font-semibold text-[#22171a]">
                  {getStatusMeta(verifiedData?.serverStatus).label}
                </span>
              </div>
            </div>

            {pledgeSaved ? (
              <div
                role="status"
                aria-live="polite"
                className="p-3.5 rounded-xl bg-[#22171a]/10 border border-[#22171a]/20 text-left text-xs text-[#22171a] font-medium"
              >
                Monthly pledge active: <span className="font-mono tabular-nums">{formatINR(pledgeAmount)}</span>/month. You can adjust this anytime from Profile settings.
              </div>
            ) : verifiedData?.isFirstDonation && !user?.is_monthly_donor ? (
              <form
                onSubmit={handleSavePostDonationPledge}
                className="p-4 rounded-xl bg-[#FAFAFA] border border-black/8 text-left space-y-3"
                noValidate
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label
                      htmlFor="post-donate-monthly-toggle"
                      className="block text-xs font-semibold text-[#171717] cursor-pointer"
                    >
                      Donate monthly?
                    </label>
                    <p className="text-xs text-[#525252] mt-0.5">
                      Set a monthly pledge amount to help cover ongoing vet bills.
                    </p>
                  </div>
                  <input
                    id="post-donate-monthly-toggle"
                    name="post_donate_monthly"
                    type="checkbox"
                    switch=""
                    checked={wantMonthly}
                    aria-expanded={wantMonthly}
                    aria-controls="post-monthly-pledge-section"
                    onChange={(e) => {
                      setWantMonthly(e.target.checked);
                      setPledgeFieldError('');
                      setPledgeError('');
                    }}
                    className="w-10 h-6 shrink-0"
                  />
                </div>

                {wantMonthly && (
                  <div id="post-monthly-pledge-section" className="space-y-2.5 pt-2 border-t border-black/8">
                    <div>
                      <label
                        htmlFor="post-monthly-pledge-amount"
                        className="block text-xs font-medium text-[#525252] mb-1"
                      >
                        Monthly Pledge Amount (₹)
                      </label>
                      <input
                        id="post-monthly-pledge-amount"
                        name="monthly_pledge_amount"
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        required
                        value={pledgeAmount}
                        placeholder="Enter monthly pledge amount"
                        aria-invalid={pledgeFieldError ? 'true' : 'false'}
                        aria-describedby={pledgeFieldError ? 'post-pledge-error' : undefined}
                        onChange={(e) => {
                          setPledgeAmount(e.target.value);
                          if (pledgeFieldError) {
                            setPledgeFieldError(validatePledgeAmount(e.target.value));
                          }
                        }}
                        onBlur={(e) => setPledgeFieldError(validatePledgeAmount(e.target.value))}
                        className="w-full min-h-[44px] text-sm font-mono tabular-nums font-semibold px-3.5 py-2 bg-white border border-black/12 rounded-lg outline-none focus:ring-2 focus:ring-[#22171a]/20 focus:border-[#22171a] text-[#171717]"
                      />
                      {pledgeFieldError && (
                        <p id="post-pledge-error" className="text-xs font-medium text-rose-700 mt-1">
                          {pledgeFieldError}
                        </p>
                      )}
                    </div>

                    {pledgeError && (
                      <p role="alert" className="text-xs font-medium text-rose-700">
                        {pledgeError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={pledgeSaving}
                      className="w-full min-h-[44px] py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      {pledgeSaving
                        ? 'Saving Pledge…'
                        : Number(pledgeAmount) >= 1
                          ? `Save ${formatINR(pledgeAmount)}/month Pledge`
                          : 'Save Monthly Pledge'}
                    </button>
                  </div>
                )}
              </form>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {verifiedData?.paymentRecordId && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await paymentService.downloadInvoicePdf(verifiedData.paymentRecordId);
                      const fallback = verifiedData.invoiceNumber
                        ? `${verifiedData.invoiceNumber}.pdf`
                        : `HelpIt-Invoice-${verifiedData.paymentId || 'Receipt'}.pdf`;
                      const filename = parseFilenameFromHeader(
                        res.headers?.['content-disposition'],
                        fallback
                      );
                      triggerBlobDownload(res.data, filename, 'application/pdf');
                    } catch (err) {
                      setErrorMsg(await extractApiError(err, 'Could not download invoice PDF.'));
                    }
                  }}
                  className="px-3.5 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Invoice PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  handleResetAndClose();
                  navigate('/payments');
                }}
                className="flex-1 py-2.5 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                View My Payments
              </button>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="px-4 py-2.5 rounded-lg bg-[#FAFAFA] border border-black/10 text-[#525252] text-xs font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleProceed} className="space-y-4">
            <p className="text-xs text-[#525252] leading-relaxed">
              {isCaseSpecific
                ? 'Your donation goes directly toward care and treatment for this rescue request.'
                : 'Your donation goes toward vet visits, surgery, medicine, and shelter food.'}
            </p>

            {/* Locked Case Banner (only when triggered from a specific rescue request) */}
            {isCaseSpecific && (
              <div className="p-3 rounded-xl bg-[#FAFAFA] border border-black/8 flex items-center gap-3 text-xs">
                <div className="w-12 h-12 rounded-lg overflow-hidden bg-white border border-black/8 shrink-0">
                  <img
                    src={casePreviewImage}
                    alt={caseTitle || 'Rescue animal'}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = getAnimalFallbackImage(animalType, 0);
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[#22171a]">
                    Rescue case donation
                  </p>
                  <p className="font-semibold text-[#171717] truncate mt-0.5">
                    {caseTitle || 'Selected Rescue Request'}
                  </p>
                </div>
              </div>
            )}

            {/* Custom Amount */}
            <div>
              <label
                htmlFor="donate-custom-amount"
                className="block text-xs font-medium text-[#171717] mb-1"
              >
                Donation Amount (₹)
              </label>
              <input
                id="donate-custom-amount"
                name="donation_amount"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                required
                placeholder="Enter donation amount"
                value={amount}
                onChange={(e) => handleDonationAmountChange(e.target.value)}
                className="w-full min-h-[44px] text-sm font-mono tabular-nums font-semibold px-3.5 py-2 bg-white border border-black/12 rounded-lg outline-none focus:ring-2 focus:ring-[#22171a]/20 focus:border-[#22171a] text-[#171717]"
              />
            </div>

            {/* First-time donation monthly pledge prompt */}
            {isFirstTimeEligible && (
              <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-black/8 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label
                      htmlFor="donate-monthly-toggle"
                      className="block text-xs font-semibold text-[#171717] cursor-pointer"
                    >
                      Want to donate monthly?
                    </label>
                    <p className="text-xs text-[#525252] mt-0.5">
                      Turn this on to set a monthly pledge amount after your first gift.
                    </p>
                  </div>
                  <input
                    id="donate-monthly-toggle"
                    name="donate_monthly"
                    type="checkbox"
                    switch=""
                    checked={wantMonthly}
                    aria-expanded={wantMonthly}
                    aria-controls="donate-monthly-pledge-fields"
                    onChange={(e) => {
                      setWantMonthly(e.target.checked);
                      setPledgeFieldError('');
                    }}
                    className="w-10 h-6 shrink-0"
                  />
                </div>

                {wantMonthly && (
                  <div id="donate-monthly-pledge-fields" className="pt-2 border-t border-black/8 space-y-1.5">
                    <label
                      htmlFor="monthly-pledge-amount"
                      className="block text-xs font-medium text-[#525252]"
                    >
                      Monthly Pledge Amount (₹)
                    </label>
                    <input
                      id="monthly-pledge-amount"
                      name="monthly_pledge_amount"
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      required
                      placeholder="Enter monthly pledge amount"
                      value={pledgeAmount}
                      aria-invalid={pledgeFieldError ? 'true' : 'false'}
                      aria-describedby={
                        pledgeFieldError ? 'monthly-pledge-help monthly-pledge-error' : 'monthly-pledge-help'
                      }
                      onChange={(e) => {
                        setPledgeAmount(e.target.value);
                        if (pledgeFieldError) {
                          setPledgeFieldError(validatePledgeAmount(e.target.value));
                        }
                      }}
                      onBlur={(e) => setPledgeFieldError(validatePledgeAmount(e.target.value))}
                      className="w-full min-h-[44px] text-sm font-mono tabular-nums font-semibold px-3.5 py-2 bg-white border border-black/12 rounded-lg outline-none focus:ring-2 focus:ring-[#22171a]/20 focus:border-[#22171a] text-[#171717]"
                    />
                    <p id="monthly-pledge-help" className="text-xs text-[#525252]">
                      {Number(pledgeAmount) >= 1
                        ? `Sets your monthly pledge to ${formatINR(pledgeAmount)}/month (editable anytime in Profile).`
                        : 'Enter the amount you want to pledge each month (editable anytime in Profile).'}
                    </p>
                    {pledgeFieldError && (
                      <p id="monthly-pledge-error" className="text-xs font-medium text-rose-700">
                        {pledgeFieldError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Recurring Plan Upsell */}
            <button
              type="button"
              onClick={() => {
                handleResetAndClose();
                navigate('/subscriptions');
              }}
              className="w-full p-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/8 text-[#22171a] text-xs font-medium flex items-center justify-between cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Repeat className="w-3.5 h-3.5 text-[#9e4760]" strokeWidth={1.5} />
                Prefer a recurring subscription? View Care Plans
              </span>
              <span>→</span>
            </button>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleResetAndClose}
                disabled={step === 'processing'}
                className="px-4 py-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#525252] border border-black/10 text-xs font-medium cursor-pointer disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={step === 'processing'}
                className="flex-1 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {step === 'processing' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Processing…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                    <span>{Number(amount) >= 1 ? `Donate ${formatINR(amount)} →` : 'Continue to Donate →'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
