import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Edit3,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  X,
  Repeat,
} from 'lucide-react';
import adminPaymentService from '@/services/adminPaymentService';
import {
  formatINR,
  formatPlanDuration,
  getStatusMeta,
  extractApiError,
  extractListAndPagination,
} from '@/utils/paymentUtils';

const EMPTY_FORM = {
  plan_code: '',
  plan_name: '',
  description: '',
  benefitsText: '',
  amount: 250,
  min_amount: 1,
  allow_custom_amount: true,
  suggestedAmountsText: '100, 250, 500, 1000',
  duration: 1,
  duration_unit: 'month',
  billing_mode: 'recurring',
  is_active: true,
  sync_with_razorpay: true,
};

const toBenefitsArray = (benefits) => {
  if (Array.isArray(benefits)) return benefits;
  if (typeof benefits === 'string') {
    try {
      const p = JSON.parse(benefits);
      if (Array.isArray(p)) return p;
    } catch {
      return benefits
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
};

export default function AdminSubscriptionPlans({ autoOpenCreate = false, onAutoOpenHandled }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // Modal Form
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [togglingId, setTogglingId] = useState('');

  useEffect(() => {
    if (autoOpenCreate) {
      setEditingPlan(null);
      setForm(EMPTY_FORM);
      setFormError('');
      setModalOpen(true);
      if (typeof onAutoOpenHandled === 'function') {
        onAutoOpenHandled();
      }
    }
  }, [autoOpenCreate, onAutoOpenHandled]);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminPaymentService.getPlans({ include_inactive: true });
      const { items } = extractListAndPagination(res.data, ['plans', 'subscription_plans']);
      setPlans(items);
    } catch (err) {
      setError(await extractApiError(err, 'Failed to fetch subscription plans.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const openCreateModal = () => {
    setEditingPlan(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (plan) => {
    setEditingPlan(plan);
    const suggested = Array.isArray(plan.suggested_amounts)
      ? plan.suggested_amounts.join(', ')
      : '';
    setForm({
      plan_code: plan.plan_code || '',
      plan_name: plan.plan_name || plan.name || '',
      description: plan.description || '',
      benefitsText: toBenefitsArray(plan.benefits).join('\n'),
      amount: Number(plan.amount || 1),
      min_amount: Number(plan.min_amount || 1),
      allow_custom_amount: Boolean(plan.allow_custom_amount),
      suggestedAmountsText: suggested,
      duration: Number(plan.duration || 1),
      duration_unit: plan.duration_unit || 'month',
      billing_mode: plan.billing_mode || 'recurring',
      is_active: plan.is_active !== false,
      sync_with_razorpay: true,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!editingPlan && !form.plan_code.trim()) {
      setFormError('Plan Code is required (e.g. monthly_care_250).');
      return;
    }
    if (!form.plan_name.trim()) {
      setFormError('Plan Name is required.');
      return;
    }
    const minAmountVal = Number(form.min_amount || 1);
    if (!Number.isFinite(minAmountVal) || minAmountVal < 1) {
      setFormError('Minimum allowed amount must be at least ₹1.');
      return;
    }
    if (!Number.isFinite(Number(form.amount)) || Number(form.amount) < minAmountVal) {
      setFormError(`Default amount must be at least ${formatINR(minAmountVal)}.`);
      return;
    }
    if (!Number.isFinite(Number(form.duration)) || Number(form.duration) < 1) {
      setFormError('Duration must be at least 1.');
      return;
    }

    const benefits = form.benefitsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const suggested_amounts = form.suggestedAmountsText
      .split(',')
      .map((v) => Number(v.trim()))
      .filter((n) => Number.isFinite(n) && n >= minAmountVal);

    const payload = {
      ...(editingPlan ? {} : { plan_code: form.plan_code.trim() }),
      plan_name: form.plan_name.trim(),
      description: form.description.trim(),
      benefits,
      amount: Number(form.amount),
      min_amount: minAmountVal,
      allow_custom_amount: Boolean(form.allow_custom_amount),
      ...(suggested_amounts.length > 0 ? { suggested_amounts } : {}),
      duration: Number(form.duration),
      duration_unit: form.duration_unit,
      billing_mode: form.billing_mode,
      is_active: Boolean(form.is_active),
      sync_with_razorpay: Boolean(form.sync_with_razorpay),
    };

    setSaving(true);
    try {
      if (editingPlan) {
        const pid = editingPlan.id || editingPlan._id;
        await adminPaymentService.updateSubscriptionPlan(pid, payload);
        setActionMsg(`Plan "${payload.plan_name}" updated.`);
      } else {
        await adminPaymentService.createSubscriptionPlan(payload);
        setActionMsg(`Plan "${payload.plan_name}" created.`);
      }
      setModalOpen(false);
      await fetchPlans();
    } catch (err) {
      setFormError(await extractApiError(err, 'Failed to save subscription plan.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (plan) => {
    const pid = plan.id || plan._id;
    if (!pid) return;
    setTogglingId(pid);
    setActionMsg('');
    try {
      const nextActive = !(plan.is_active !== false);
      await adminPaymentService.updateSubscriptionPlan(pid, {
        is_active: nextActive,
        sync_with_razorpay: true,
      });
      setActionMsg(
        `Plan "${plan.plan_name || plan.name}" ${nextActive ? 'activated' : 'deactivated'}.`
      );
      await fetchPlans();
    } catch (err) {
      setActionMsg(`Error: ${await extractApiError(err, 'Failed to update plan status.')}`);
    } finally {
      setTogglingId('');
    }
  };

  const handleSyncRazorpay = async (plan) => {
    const pid = plan.id || plan._id;
    if (!pid) return;
    setTogglingId(pid);
    setActionMsg('');
    try {
      await adminPaymentService.updateSubscriptionPlan(pid, {
        sync_with_razorpay: true,
      });
      setActionMsg(`Plan "${plan.plan_name || plan.name}" synced with Razorpay.`);
      await fetchPlans();
    } catch (err) {
      setActionMsg(`Error: ${await extractApiError(err, 'Failed to sync plan with Razorpay.')}`);
    } finally {
      setTogglingId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
            <Repeat className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
            <span>Subscription Plans Catalog <span className="font-mono tabular-nums text-neutral-500">({plans.length})</span></span>
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Create, edit, activate/deactivate plans and synchronize with Razorpay
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchPlans}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Subscription Plan</span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div
          className={`p-3 rounded-xl text-xs font-medium border ${
            !actionMsg.startsWith('Error:')
              ? 'bg-[#22171a]/10 border-[#22171a]/20 text-[#22171a]'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {actionMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl p-12 border border-black/8 text-center space-y-3">
          <Loader2 className="w-7 h-7 text-[#22171a] animate-spin mx-auto" />
          <p className="text-xs text-neutral-600 font-medium">Loading subscription plans…</p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl p-8 border border-rose-200 text-center space-y-3">
          <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
          <p className="text-xs text-rose-700">{error}</p>
        </div>
      ) : plans.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 border border-dashed border-black/15 text-center space-y-3">
          <p className="text-sm font-semibold text-neutral-900">No Subscription Plans Found</p>
          <p className="text-xs text-neutral-500">
            Click "Add Subscription Plan" to create your first plan and sync it with Razorpay.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {plans.map((plan) => {
            const pid = plan.id || plan._id;
            const isActive = plan.is_active !== false;
            const statusMeta = getStatusMeta(isActive ? 'active' : 'cancelled');
            const benefits = toBenefitsArray(plan.benefits);
            const busy = togglingId === pid;

            return (
              <div
                key={pid}
                className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-medium text-neutral-600 bg-neutral-100 border border-black/8 px-2.5 py-0.5 rounded-md">
                      {plan.plan_code || pid}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusMeta.className}`}
                    >
                      {isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-semibold text-neutral-900">
                      {plan.plan_name || plan.name}
                    </h4>
                    <p className="text-xs text-[#22171a] font-mono tabular-nums font-semibold mt-0.5">
                      {formatINR(plan.amount, plan.currency)} ·{' '}
                      {formatPlanDuration(plan.duration, plan.duration_unit)}
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5 capitalize font-medium">
                      Mode: {plan.billing_mode || 'recurring'}
                      {plan.allow_custom_amount ? ` · Custom ≥ ₹${plan.min_amount || 1}` : ''}
                      {plan.razorpay_plan_id ? ` · RZP: ${plan.razorpay_plan_id}` : ''}
                    </p>
                    {Array.isArray(plan.suggested_amounts) && plan.suggested_amounts.length > 0 && (
                      <p className="text-[11px] font-mono tabular-nums text-neutral-600 mt-0.5">
                        Presets: {plan.suggested_amounts.map((a) => formatINR(a, plan.currency)).join(', ')}
                      </p>
                    )}
                  </div>

                  {plan.description && (
                    <p className="text-xs text-neutral-600 leading-relaxed">{plan.description}</p>
                  )}

                  {benefits.length > 0 && (
                    <ul className="space-y-1 text-[11px] text-neutral-600 pt-1">
                      {benefits.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#22171a] shrink-0 mt-0.5" strokeWidth={1.75} />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-black/8 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(plan)}
                    className="flex-1 py-2 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-black/8 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#9e4760]" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleActive(plan)}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors ${
                      isActive
                        ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                        : 'bg-[#22171a]/10 hover:bg-[#22171a]/20 text-[#22171a] border border-[#22171a]/20'
                    }`}
                  >
                    {isActive ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>{isActive ? 'Deactivate' : 'Activate'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSyncRazorpay(plan)}
                    className="w-full py-2 px-3 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>Sync with Razorpay</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Plan Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            className="bg-white border border-black/8 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 text-neutral-900 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <h3 className="text-base font-semibold text-neutral-900">
                {editingPlan ? 'Edit Subscription Plan' : 'Create Subscription Plan'}
              </h3>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              {!editingPlan && (
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Plan code *</label>
                  <input
                    type="text"
                    required
                    value={form.plan_code}
                    onChange={(e) => setForm({ ...form, plan_code: e.target.value })}
                    placeholder="e.g. monthly_hero_250"
                    className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 font-mono outline-none focus:border-[#22171a]"
                  />
                </div>
              )}

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Plan name *</label>
                <input
                  type="text"
                  required
                  value={form.plan_name}
                  onChange={(e) => setForm({ ...form, plan_name: e.target.value })}
                  placeholder="e.g. Monthly Hero Plus"
                  className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 font-mono tabular-nums outline-none focus:border-[#22171a]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Duration *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.duration}
                    onChange={(e) => setForm({ ...form, duration: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 font-mono tabular-nums outline-none focus:border-[#22171a]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Unit *</label>
                  <select
                    value={form.duration_unit}
                    onChange={(e) => setForm({ ...form, duration_unit: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                  >
                    <option value="month">Month</option>
                    <option value="year">Year</option>
                    <option value="week">Week</option>
                    <option value="day">Day</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-neutral-600 mr-1">Quick duration:</span>
                {[
                  { label: '1 Month', duration: 1, duration_unit: 'month' },
                  { label: '3 Months', duration: 3, duration_unit: 'month' },
                  { label: '6 Months', duration: 6, duration_unit: 'month' },
                  { label: '12 Months (Yearly)', duration: 12, duration_unit: 'month' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        duration: preset.duration,
                        duration_unit: preset.duration_unit,
                      }))
                    }
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                      Number(form.duration) === preset.duration &&
                      form.duration_unit === preset.duration_unit
                        ? 'bg-[#22171a] text-white border-[#22171a]'
                        : 'bg-neutral-100 text-neutral-700 border-black/8 hover:bg-neutral-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Billing mode</label>
                  <select
                    value={form.billing_mode}
                    onChange={(e) => setForm({ ...form, billing_mode: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                  >
                    <option value="recurring">Recurring Subscription</option>
                    <option value="one_time">One-Time Plan</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Minimum amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={form.min_amount}
                    onChange={(e) => setForm({ ...form, min_amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 font-mono tabular-nums outline-none focus:border-[#22171a]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">
                  Suggested amounts (comma-separated, e.g. 100, 250, 500, 1000)
                </label>
                <input
                  type="text"
                  value={form.suggestedAmountsText}
                  onChange={(e) => setForm({ ...form, suggestedAmountsText: e.target.value })}
                  placeholder="100, 250, 500, 1000"
                  className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 font-mono outline-none focus:border-[#22171a]"
                />
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Supports emergency ambulance & vet surgeries monthly."
                  className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                />
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">
                  Benefits (one per line)
                </label>
                <textarea
                  rows={3}
                  value={form.benefitsText}
                  onChange={(e) => setForm({ ...form, benefitsText: e.target.value })}
                  placeholder={'Emergency rescue dispatch\nMonthly impact report\nOfficial PDF receipt'}
                  className="w-full px-3 py-2 bg-neutral-50 border border-black/10 rounded-lg text-neutral-900 outline-none focus:border-[#22171a]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="flex items-center gap-2 font-medium text-neutral-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="w-4 h-4 accent-[#22171a] rounded"
                  />
                  <span>Active Plan</span>
                </label>

                <label className="flex items-center gap-2 font-medium text-neutral-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.allow_custom_amount}
                    onChange={(e) => setForm({ ...form, allow_custom_amount: e.target.checked })}
                    className="w-4 h-4 accent-[#22171a] rounded"
                  />
                  <span>Allow Custom Amount</span>
                </label>

                <label className="flex items-center gap-2 font-medium text-neutral-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.sync_with_razorpay}
                    onChange={(e) => setForm({ ...form, sync_with_razorpay: e.target.checked })}
                    className="w-4 h-4 accent-[#9e4760] rounded"
                  />
                  <span>Sync with Razorpay</span>
                </label>
              </div>

              {formError && (
                <p className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                  {formError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-700 font-medium cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-50 text-white font-semibold cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{saving ? 'Saving…' : editingPlan ? 'Save Plan Changes' : 'Create Plan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
