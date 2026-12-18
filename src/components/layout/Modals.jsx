import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, PhoneCall, X, HelpCircle, Wallet, Bell } from 'lucide-react';

// ── Call Details Modal ────────────────────────────────────────────────────────
export const CallDetailsModal = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const contacts = [
    { title: 'Emergency Animal Dispatch (24/7)', number: '1-800-785-7311', type: 'Toll-Free', primary: true },
    { title: 'Critical Trauma Ambulance Control', number: '+91 98765 43210', type: 'Rapid Mobile' },
    { title: 'Avian & Wildlife Specialty Desk', number: '+91 98765 43211', type: 'Wildlife Unit' },
    { title: 'Central Veterinary Hospital Desk', number: '+91 11 2345 6789', type: 'Clinical Desk' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-black/10 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#525252] hover:text-[#171717] transition-colors p-1.5 rounded-lg hover:bg-[#F4F4F5] cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-[#22171a]/10 text-[#22171a] flex items-center justify-center">
            <PhoneCall className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#171717]">Emergency Call Directory</h3>
            <p className="text-xs text-[#525252]">24/7 Field dispatch and ambulance helplines</p>
          </div>
        </div>

        <div className="space-y-2.5">
          {contacts.map((c, i) => (
            <div
              key={i}
              className={`p-3.5 rounded-xl border flex items-center justify-between transition-colors ${c.primary
                ? 'bg-[#FAFAFA] border-[#22171a]/30'
                : 'bg-white border-black/8 hover:border-black/20'
                }`}
            >
              <div>
                <span className="text-[11px] font-medium text-[#22171a] bg-[#22171a]/8 px-2 py-0.5 rounded-md">
                  {c.type}
                </span>
                <p className="text-xs font-medium text-[#171717] mt-1">{c.title}</p>
                <p className="text-sm font-semibold text-[#22171a] font-mono tabular-nums mt-0.5">
                  {c.number}
                </p>
              </div>
              <a
                href={`tel:${c.number.replace(/\s+/g, '')}`}
                className="w-9 h-9 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Dial"
              >
                <Phone className="w-4 h-4" strokeWidth={1.5} />
              </a>
            </div>
          ))}
        </div>

        <div className="mt-4 p-3 rounded-xl bg-[#FAFAFA] border border-black/8 text-[#525252] text-xs leading-relaxed flex items-start gap-2">
          <span>
            For roadside injuries, keep the animal calm, do not force food or water, and share exact GPS coordinates when calling.
          </span>
        </div>
      </div>
    </div>
  );
};

// ── Help & FAQ Modal ──────────────────────────────────────────────────────────
export const HelpModal = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const faqs = [
    { q: 'How does RescuePulse verify donations?', a: 'Each rupee spent is matched against vet clinic invoices and pharmacy bills posted publicly on the feed.' },
    { q: 'What should I do if I find an injured animal?', a: 'Tap "SOS Alert" at the top of your screen, attach a clear photo and GPS pin, and nearby verified volunteers will be notified.' },
    { q: 'How do I become a verified volunteer?', a: 'Open your Profile page and submit a volunteer application, or update your availability once approved by an admin.' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-black/10 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#525252] hover:text-[#171717] transition-colors p-1.5 rounded-lg hover:bg-[#F4F4F5] cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-[#22171a]/10 text-[#22171a] flex items-center justify-center">
            <HelpCircle className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#171717]">RescuePulse Help & Triage</h3>
            <p className="text-xs text-[#525252]">Guidelines, support protocols, and community FAQs</p>
          </div>
        </div>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {faqs.map((f, i) => (
            <div key={i} className="p-3.5 rounded-xl bg-[#FAFAFA] border border-black/8">
              <p className="text-xs font-semibold text-[#171717] mb-1">{f.q}</p>
              <p className="text-xs text-[#525252] leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 pt-4 border-t border-black/8 flex items-center justify-between text-xs text-[#525252]">
          <span>Need email support?</span>
          <a href="mailto:support@rescuepulse.org" className="font-semibold text-[#22171a] hover:underline">
            support@rescuepulse.org
          </a>
        </div>
      </div>
    </div>
  );
};

// ── Notifications Drawer / Modal ──────────────────────────────────────────────
export const NotificationsModal = ({ isOpen, onClose, alerts = [], onClear }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-black/10 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#525252] hover:text-[#171717] transition-colors p-1.5 rounded-lg hover:bg-[#F4F4F5] cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center justify-between mb-5 pr-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#9e4760]/10 text-[#9e4760] flex items-center justify-center">
              <Bell className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#171717]">Notifications</h3>
              <p className="text-xs text-[#525252]">Rescue dispatch alerts and account updates</p>
            </div>
          </div>
          {alerts.length > 0 && onClear && (
            <button
              onClick={onClear}
              className="text-xs font-medium text-[#525252] hover:text-red-600 transition-colors cursor-pointer px-2 py-1 rounded-lg hover:bg-[#F4F4F5]"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
          {alerts.length === 0 ? (
            <div className="py-10 text-center text-[#525252]">
              <p className="text-xs font-semibold text-[#171717]">No new notifications</p>
              <p className="text-xs text-[#737373] mt-0.5">You have read everything.</p>
            </div>
          ) : (
            alerts.map((al, idx) => {
              const isAccepted = al.type === 'rescue_accepted' || al.isAccepted;
              const isDonorImpact = al.type === 'donor_funds_used';
              const isResolved = al.type === 'rescue_resolved';
              const isPaymentEvent =
                al.type?.startsWith('payment_') ||
                al.type?.startsWith('subscription_') ||
                al.type?.startsWith('refund_');
              const icon = isDonorImpact
                ? 'FUND'
                : isResolved
                  ? 'DONE'
                  : isAccepted
                    ? 'RESCUE'
                    : isPaymentEvent
                      ? al.severity === 'error'
                        ? 'ERR'
                        : al.type?.includes('subscription')
                          ? 'PLAN'
                          : 'PAY'
                      : 'SOS';
              return (
                <div
                  key={al.id || idx}
                  className={`p-3.5 rounded-xl border flex items-start gap-3 transition-colors ${
                    isDonorImpact || isResolved || isAccepted || (isPaymentEvent && al.severity === 'success')
                      ? 'bg-[#22171a]/8 border-[#22171a]/20 text-[#171717]'
                      : isPaymentEvent && al.severity === 'error'
                        ? 'bg-rose-50 border-rose-200 text-[#171717]'
                        : 'bg-[#FAFAFA] border-black/8 text-[#171717]'
                  }`}
                >
                  <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#22171a]/10 text-[#22171a] mt-0.5 shrink-0">{icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-xs font-semibold truncate ${isDonorImpact || isResolved || isAccepted ? 'text-[#22171a]' : 'text-[#171717]'}`}>
                        {al.title || (isAccepted ? 'Volunteer Dispatched' : 'Notification')}
                      </p>
                      {isDonorImpact ? (
                        <span className="text-[11px] font-medium bg-[#22171a] text-white px-2 py-0.5 rounded-md shrink-0">
                          Funds Used
                        </span>
                      ) : isResolved ? (
                        <span className="text-[11px] font-medium bg-[#22171a] text-white px-2 py-0.5 rounded-md shrink-0">
                          Resolved
                        </span>
                      ) : isAccepted && (
                        <span className="text-[11px] font-medium bg-[#22171a] text-white px-2 py-0.5 rounded-md shrink-0">
                          In Progress
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-1 leading-relaxed text-[#525252]">
                      {al.description || al.message || al.location}
                    </p>
                    {al.volunteerPhone && (
                      <p className="text-xs text-[#22171a] font-mono tabular-nums font-medium mt-1">
                        Responder Phone: {al.volunteerPhone}
                      </p>
                    )}
                    {al.areaName && (
                      <p className="text-xs text-[#525252] mt-0.5">
                        Location: {al.areaName}
                      </p>
                    )}
                    <span className="text-[11px] text-[#737373] font-mono tabular-nums mt-1.5 block">
                      {al.timestamp ? new Date(al.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

// ── Wallet / Impact Ledger Modal ──────────────────────────────────────────────
export const WalletModal = ({ isOpen, onClose, user, onOpenDonate }) => {
  const navigate = useNavigate();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-black/10 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#525252] hover:text-[#171717] transition-colors p-1.5 rounded-lg hover:bg-[#F4F4F5] cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-[#22171a]/10 text-[#22171a] flex items-center justify-center">
            <Wallet className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#171717]">Impact Wallet</h3>
            <p className="text-xs text-[#525252]">Verified contributions, subscriptions & receipts</p>
          </div>
        </div>

        <div className="bg-[#22171a] text-white rounded-xl p-5 mb-4">
          <p className="text-xs font-medium text-white/75">Total Lifetime Contribution</p>
          <p className="font-mono text-3xl font-semibold tabular-nums mt-1 text-white">
            ₹{Number(user?.total_donated || 0).toLocaleString('en-IN')}
          </p>

          <div className="mt-4 pt-4 border-t border-white/15 flex items-center justify-between text-xs">
            <div>
              <span className="text-white/70 block text-xs">Monthly Pledge</span>
              <span className="font-mono font-semibold tabular-nums text-white">
                {user?.is_monthly_donor ? `₹${Number(user.monthly_pledge_amount || 0).toLocaleString('en-IN')}/mo` : 'Inactive'}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-white/15 text-white text-xs font-medium">
              FIFO Tracked
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/subscriptions');
            }}
            className="p-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/8 text-[#22171a] text-xs font-semibold text-center cursor-pointer transition-colors"
          >
            Plans
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/my-subscription');
            }}
            className="p-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/8 text-[#22171a] text-xs font-semibold text-center cursor-pointer transition-colors"
          >
            Subscription
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/payments');
            }}
            className="p-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-black/8 text-[#22171a] text-xs font-semibold text-center cursor-pointer transition-colors"
          >
            Payments
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              onClose();
              if (onOpenDonate) onOpenDonate();
            }}
            className="flex-1 py-2.5 px-4 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold transition-colors active:scale-[0.98] text-center cursor-pointer"
          >
            Add Contribution
          </button>
          <button
            onClick={onClose}
            className="py-2.5 px-4 rounded-lg border border-black/10 hover:bg-[#F4F4F5] text-[#171717] text-xs font-medium transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
