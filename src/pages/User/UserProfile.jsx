import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import api, { userAPI, postAPI, volunteerAPI, rescueAPI } from '../../services/api';
import { AppLayout } from '../../components/layout/AppLayout';
import { CaseUpdatesTimeline } from '../../components/feed/CaseUpdatesTimeline';
import { ImageLightbox } from '../../components/feed/ImageLightbox';
import { resolveMediaUrl, extractMediaItems } from '../../utils/mediaUrl';
import {
  User,
  Shield,
  CheckCircle2,
  Calendar,
  Mail,
  Phone,
  MapPin,
  Camera,
  Heart,
  Receipt,
  Settings,
  Repeat,
  Award,
  Clock,
  Compass,
  KeyRound,
  Trash2,
  X,
  Check,
  CreditCard,
  Edit3,
  Ambulance,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  ShieldCheck,
  AlertTriangle,
  Maximize2,
} from 'lucide-react';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

// ─── Notification preferences (local storage persistence) ─────────────────────
const NOTIF_PREFS = [
  { key: 'sos', label: 'SOS Alerts nearby', desc: 'Get notified for rescue requests within your dispatch range', default: true },
  { key: 'receipt', label: 'Donation receipts', desc: 'Email & in-app confirmation for every payment', default: true },
  { key: 'digest', label: 'Weekly impact digest', desc: 'Summary of rescues & donations every Monday', default: false },
  { key: 'badge', label: 'Account milestones', desc: 'Notify when you reach a new milestone', default: true },
];

// ─── Sprint countdown hook ─────────────────────────────────────────────────
function useSprintTimer(enabled, initialSeconds = 3600) {
  const [remaining, setRemaining] = useState(initialSeconds);
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setRemaining((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [enabled]);
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────
const RescueCard = ({ r, onOpenLightbox }) => {
  const statusStyles = {
    published: 'bg-[#22171a]/10 text-[#22171a] border-[#22171a]/20',
    resolved: 'bg-[#22171a]/10 text-[#22171a] border-[#22171a]/20',
    'in-progress': 'bg-sky-50 text-sky-700 border-sky-200',
    hospitalized: 'bg-purple-50 text-purple-700 border-purple-200',
    cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
    fake: 'bg-rose-50 text-rose-700 border-rose-200',
  }[r.status] || 'bg-amber-50 text-amber-700 border-amber-200';

  const labelText =
    r.status === 'published' ? 'Published' :
      r.status === 'resolved' ? 'Resolved' :
        r.status === 'in-progress' ? 'In Progress' :
          r.status === 'hospitalized' ? 'Hospitalized' :
            r.status === 'cancelled' ? 'Cancelled' :
              r.status === 'fake' ? 'Marked Fake' : (r.status || 'Active');

  const mediaList = Array.isArray(r.media_urls)
    ? r.media_urls
    : typeof r.media_urls === 'string'
      ? (() => { try { return JSON.parse(r.media_urls); } catch { return []; } })()
      : [];

  const rawThumb = mediaList.length > 0
    ? (typeof mediaList[0] === 'string' ? mediaList[0] : mediaList[0]?.url)
    : null;

  const thumb = resolveMediaUrl(rawThumb) || 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=400&q=80';
  const allPhotos = extractMediaItems(r).filter((m) => m.type !== 'video');
  const lightboxImages = allPhotos.length > 0 ? allPhotos : [{ url: thumb, alt: r.title || 'Rescue Case' }];
  const taggedDonors = Array.isArray(r.donor_contributions)
    ? r.donor_contributions
    : Array.isArray(r.tagged_donors)
      ? r.tagged_donors
      : [];
  const bills = Array.isArray(r.bill_urls) ? r.bill_urls : [];
  const totalExp = Number(r.total_expense || r.expense_amount || 0);

  return (
    <div className="bg-white rounded-2xl border border-black/8 overflow-hidden shadow-xs hover:border-black/15 transition-colors flex flex-col justify-between">
      <button
        type="button"
        onClick={() => onOpenLightbox?.(lightboxImages, r.title || 'Rescue Case')}
        className="relative aspect-[4/5] w-full bg-neutral-100 overflow-hidden block text-left group cursor-zoom-in"
        aria-label={`View full image for ${r.title || 'Rescue Case'}`}
      >
        <img src={thumb} alt={r.title || 'Rescue Case'} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        <span className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border shadow-xs ${statusStyles}`}>
          {labelText}
        </span>
        <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-neutral-900/80 text-white text-[11px] font-mono tabular-nums font-medium">
          #{r.id ? String(r.id).slice(-6) : 'RP'}
        </span>
        <span className="absolute bottom-2.5 right-2.5 w-7 h-7 rounded-lg bg-neutral-900/70 text-white flex items-center justify-center border border-white/15">
          <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
        </span>
      </button>

      <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-neutral-900 truncate">{r.title || 'Rescue Mission'}</h4>
            <span className="text-[11px] font-mono tabular-nums text-neutral-500 shrink-0">{fmtDate(r.resolved_at || r.created_at)}</span>
          </div>
          {(r.is_raiser || r.is_donor) && (
            <div className="flex flex-wrap gap-1">
              {r.is_raiser && (
                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium">
                  Raised by you
                </span>
              )}
              {r.is_donor && Number(r.my_contribution_amount || 0) > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#22171a]/10 text-[#22171a] border border-[#22171a]/20 text-[11px] font-medium font-mono tabular-nums">
                  Your {fmtINR(r.my_contribution_amount)} used
                </span>
              )}
            </div>
          )}
          <p className="text-xs text-neutral-600 line-clamp-2">
            {r.admin_remarks || r.content || r.description || 'Verified recovery and medical log.'}
          </p>
          {taggedDonors.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {taggedDonors.slice(0, 4).map((dn, idx) => (
                <span
                  key={`${r.id}-donor-${idx}`}
                  className="px-2 py-0.5 rounded-md bg-neutral-100 border border-black/8 text-[11px] font-medium text-neutral-700"
                >
                  {dn.name || 'Donor'}: <strong className="font-mono tabular-nums text-[#22171a]">{fmtINR(dn.amount_used)}</strong>
                </span>
              ))}
              {taggedDonors.length > 4 && (
                <span className="text-[10px] font-bold text-[#204B46]/70">+{taggedDonors.length - 4} more</span>
              )}
            </div>
          )}
          {bills.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {bills.map((b, idx) => {
                const href = resolveMediaUrl(typeof b === 'string' ? b : b?.url);
                if (!href) return null;
                return (
                  <a
                    key={`${r.id}-bill-${idx}`}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#22171a] hover:underline"
                  >
                    <Receipt className="w-3 h-3" />
                    Bill #{idx + 1}
                  </a>
                );
              })}
            </div>
          )}
          <CaseUpdatesTimeline updates={r.case_updates} compact defaultExpanded={false} />
        </div>

        <div className="pt-3 border-t border-[#E6DFC8] flex items-center justify-between text-xs">
          <span className="text-[#204B46] font-bold truncate">
            {r.animal_type ? `${r.animal_type}` : ''}
            {totalExp > 0 ? ` · Expense ${fmtINR(totalExp)}` : ''}
          </span>
          <span className="text-[#22171a] font-medium text-[11px] shrink-0">
            {r.status === 'resolved' ? 'Settled Case' : 'Verified Log'}
          </span>
        </div>
      </div>
    </div>
  );
};

const DonationRow = ({ d }) => {
  const dType = d.type || d.donation_type || 'occasional';
  const dTitle = d.case_details?.title || d.case_title || d.case || 'General Relief Fund';
  const dDate = d.date || d.created_at;
  const dAmount = d.amount || 0;
  const dStatus = d.status || 'captured';

  return (
    <div className="p-4 rounded-xl bg-white border border-black/8 hover:bg-neutral-50 transition-colors flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-lg bg-neutral-100 text-[#22171a] flex items-center justify-center shrink-0">
          <Receipt className="w-4 h-4" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-neutral-900 truncate">{dTitle}</p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[11px] font-medium text-[#22171a] bg-[#22171a]/10 px-2 py-0.5 rounded-md capitalize">
              {dType.replace('_', ' ')}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-neutral-500">{fmtDate(dDate)}</span>
          </div>
        </div>
      </div>

      <div className="text-right shrink-0">
        <p className="text-sm font-semibold font-mono tabular-nums text-[#22171a]">{fmtINR(dAmount)}</p>
        <span className="text-[11px] font-medium text-neutral-600 flex items-center justify-end gap-1 capitalize">
          {dStatus}
        </span>
      </div>
    </div>
  );
};

// ─── Modals ───────────────────────────────────────────────────────────────────
const UploadAvatarModal = ({ onClose, onUploaded }) => {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');

  const handleFile = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { setErr('Max file size is 5 MB.'); return; }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setErr('');
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setErr('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await userAPI.uploadProfilePicture(fd);
      onUploaded(res.data?.profile_picture || res.data?.user?.profile_picture || '');
      onClose();
    } catch (e) {
      setErr(e.response?.data?.message || 'Upload failed. Try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-black/8 relative" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-neutral-900">Update Profile Photo</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-600 hover:text-neutral-900 flex items-center justify-center cursor-pointer transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="w-32 h-32 rounded-2xl mx-auto overflow-hidden bg-neutral-50 border-2 border-dashed border-black/15 flex items-center justify-center mb-4">
          {preview ? (
            <img src={preview} alt="preview" className="w-full h-full object-cover" />
          ) : (
            <div className="text-center p-3 text-neutral-500 text-xs">
              <Camera className="w-6 h-6 mx-auto mb-1 text-neutral-600" strokeWidth={1.75} />
              <span>Choose photo</span>
            </div>
          )}
        </div>

        <input type="file" accept="image/*" onChange={handleFile} className="hidden" id="avatar-file" />
        <label htmlFor="avatar-file" className="block w-full py-2.5 text-center rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-medium cursor-pointer transition-colors mb-3 border border-black/8">
          Select from device
        </label>

        {err && <p className="text-xs text-red-600 bg-red-50 border border-red-200 p-2 rounded-lg text-center mb-3">{err}</p>}

        <div className="flex items-center gap-2">
          <button
            onClick={handleUpload}
            disabled={!file || uploading}
            className="flex-1 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {uploading ? 'Uploading…' : 'Save Photo'}
          </button>
          <button onClick={onClose} className="px-4 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-medium cursor-pointer border border-black/8 transition-colors">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

const EditProfileModal = ({ user, onClose, onSave }) => {
  const [form, setForm] = useState({
    name: user?.name ?? '',
    phone: user?.phone ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.phone && !/^[0-9]{10}$/.test(form.phone)) {
      setError('Phone must be exactly 10 digits.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {};
      if (form.name.trim().length >= 3) payload.name = form.name.trim();
      if (form.phone) payload.phone = form.phone.trim();
      const res = await userAPI.updateProfile(payload);
      onSave(res.data?.user || res.data?.data || payload);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-black/8 relative" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-neutral-900">Edit Profile</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-600 hover:text-neutral-900 flex items-center justify-center cursor-pointer transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">Full name</label>
            <input
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Min. 3 characters"
              className="w-full text-xs font-medium px-3.5 py-2.5 bg-neutral-50 border border-black/10 text-neutral-900 rounded-lg outline-none focus:ring-2 focus:ring-[#22171a]/20 focus:border-[#22171a]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">Phone (10 digits)</label>
            <input
              name="phone"
              value={form.phone}
              onChange={handleChange}
              maxLength={10}
              placeholder="9876543210"
              className="w-full text-xs font-mono tabular-nums font-medium px-3.5 py-2.5 bg-neutral-50 border border-black/10 text-neutral-900 rounded-lg outline-none focus:ring-2 focus:ring-[#22171a]/20 focus:border-[#22171a]"
            />
          </div>

          {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 p-2.5 rounded-lg">{error}</p>}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-medium cursor-pointer border border-black/8 transition-colors">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ChangePasswordModal = ({ onClose }) => {
  const [form, setForm] = useState({ oldPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) { setErr('Passwords do not match.'); return; }
    if (form.newPassword.length < 8) { setErr('New password must be at least 8 characters.'); return; }
    setSaving(true); setErr(''); setMsg('');
    try {
      await userAPI.changePassword(form.oldPassword, form.newPassword);
      setMsg('Password updated.');
      setTimeout(onClose, 1500);
    } catch (e) {
      setErr(e.response?.data?.message || 'Change failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-black/8 relative" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-neutral-900">Change Password</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-600 hover:text-neutral-900 flex items-center justify-center cursor-pointer transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {['oldPassword', 'newPassword', 'confirm'].map((field) => (
            <div key={field}>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {field === 'oldPassword' ? 'Current password' : field === 'newPassword' ? 'New password' : 'Confirm password'}
              </label>
              <input
                type="password"
                name={field}
                value={form[field]}
                onChange={handleChange}
                required
                className="w-full text-xs font-medium px-3 py-2 bg-neutral-50 border border-black/10 text-neutral-900 rounded-lg outline-none focus:ring-2 focus:ring-[#22171a]/20 focus:border-[#22171a]"
              />
            </div>
          ))}

          {err && <p className="text-xs text-red-600 bg-red-50 border border-red-200 p-2 rounded-lg">{err}</p>}
          {msg && <p className="text-xs text-[#22171a] bg-[#22171a]/10 border border-[#22171a]/20 p-2 rounded-lg">{msg}</p>}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {saving ? 'Saving…' : 'Update Password'}
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-medium cursor-pointer border border-black/8 transition-colors">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const MonthlyPledgeModal = ({ user, onClose, onSave }) => {
  const [isDonor, setIsDonor] = useState(user?.is_monthly_donor ?? false);
  const [amount, setAmount] = useState(Number(user?.monthly_pledge_amount || 500));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isDonor && (!amount || amount < 1)) { setErr('Enter a valid pledge amount.'); return; }
    setSaving(true); setErr('');
    try {
      await userAPI.updateMonthlyPledge(isDonor, isDonor ? amount : 0);
      onSave({ is_monthly_donor: isDonor, monthly_pledge_amount: isDonor ? amount : 0 });
      onClose();
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed to update pledge.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-black/8 relative" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-neutral-900">Monthly Pledge</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-600 border border-black/8 flex items-center justify-center cursor-pointer transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-xl bg-neutral-50 border border-black/8">
            <div>
              <p className="text-xs font-semibold text-neutral-900">Enable recurring pledge</p>
              <p className="text-[11px] text-neutral-500">Automate recurring animal care</p>
            </div>
            <input
              type="checkbox"
              checked={isDonor}
              onChange={(e) => setIsDonor(e.target.checked)}
              className="w-4 h-4 accent-[#22171a] rounded cursor-pointer"
            />
          </div>

          {isDonor && (
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Monthly amount (₹)
              </label>
              <input
                type="number"
                min="50"
                step="50"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full text-sm font-mono tabular-nums font-semibold px-3.5 py-2.5 bg-white border border-black/10 rounded-lg outline-none focus:border-[#22171a] text-neutral-900"
              />
            </div>
          )}

          {err && <p className="text-xs text-red-600 bg-red-50 border border-red-200 p-2 rounded-lg">{err}</p>}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Pledge'}
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border border-black/8 text-xs font-medium cursor-pointer transition-colors">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const DeleteAccountModal = ({ onClose, onDeleted }) => {
  const [confirm, setConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState('');

  const handleDelete = async () => {
    if (confirm !== 'DELETE') { setErr('Type DELETE to confirm.'); return; }
    setDeleting(true); setErr('');
    try {
      await userAPI.deleteAccount();
      onDeleted();
    } catch (e) {
      setErr(e.response?.data?.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-black/8 relative" onClick={(e) => e.stopPropagation()}>
        <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mb-3 mx-auto">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <h3 className="text-base font-semibold text-neutral-900 text-center">Delete Account?</h3>
        <p className="text-xs text-neutral-500 text-center mt-1 mb-4">
          This action is permanent and cannot be undone. All your session data will be cleared.
        </p>

        <div className="space-y-3">
          <input
            type="text"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder='Type "DELETE"'
            className="w-full text-xs font-mono font-medium px-3 py-2.5 bg-neutral-50 border border-black/10 rounded-lg outline-none focus:border-red-500 text-center"
          />

          {err && <p className="text-xs text-red-600 bg-red-50 border border-red-200 p-2 rounded-lg text-center">{err}</p>}

          <div className="flex items-center gap-2">
            <button
              onClick={handleDelete}
              disabled={deleting || confirm !== 'DELETE'}
              className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {deleting ? 'Deleting…' : 'Delete Account'}
            </button>
            <button onClick={onClose} className="px-4 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-medium cursor-pointer border border-black/8 transition-colors">
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Notification Toggle Row ──────────────────────────────────────────────────
const NotifToggleRow = ({ pref }) => {
  const storageKey = `notif_${pref.key}`;
  const [on, setOn] = useState(() => {
    const stored = localStorage.getItem(storageKey);
    return stored !== null ? stored === 'true' : pref.default;
  });
  const toggle = () => {
    const next = !on;
    setOn(next);
    localStorage.setItem(storageKey, String(next));
  };
  return (
    <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
      <div className="min-w-0 pr-3">
        <p className="text-xs font-bold text-slate-900">{pref.label}</p>
        <p className="text-[11px] text-slate-400 mt-0.5">{pref.desc}</p>
      </div>
      <button
        onClick={toggle}
        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${on ? 'bg-[#22171a]' : 'bg-[#E6DFC8]'
          }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${on ? 'translate-x-5' : 'translate-x-0'
            }`}
        />
      </button>
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function UserProfile() {
  const navigate = useNavigate();
  const { user, updateUser, logout } = useAuthStore();

  const [activeTab, setActiveTab] = useState('rescues');
  const [resolvedFilter, setResolvedFilter] = useState('all'); // 'all' | 'raised' | 'funded'
  const [modal, setModal] = useState(null);
  const [lightboxData, setLightboxData] = useState(null);

  const [profile, setProfile] = useState(user || null);
  const [donations, setDonations] = useState([]);
  const [rescues, setRescues] = useState([]);
  const [raisedRescues, setRaisedRescues] = useState([]);
  const [resolvedCases, setResolvedCases] = useState([]);
  const [donStats, setDonStats] = useState({ total: 0, remaining: 0, utilized: 0, cases: 0 });
  const [loading, setLoading] = useState({ profile: true, donations: true, rescues: true });

  const sprintTime = useSprintTimer(profile?.is_one_hour_hero);

  const fetchProfileRescuesAndDonations = useCallback((isMountedRef = { current: true }) => {
    userAPI.getMyDonations({ page: 1, limit: 50 })
      .then((res) => {
        if (!isMountedRef.current) return;
        const dataObj = res.data?.data;
        const list = Array.isArray(dataObj?.donations)
          ? dataObj.donations
          : Array.isArray(dataObj)
            ? dataObj
            : Array.isArray(res.data?.donations)
              ? res.data.donations
              : [];
        setDonations(list);

        const overview = dataObj?.overview;
        if (overview) {
          setDonStats({
            total: Number(overview.lifetime_donated || 0),
            remaining: Number(overview.remaining_balance ?? 0),
            utilized: Number(overview.utilized_amount ?? 0),
            cases: Number(overview.successful_transactions || overview.total_transactions || list.length),
          });
        } else {
          const total = list.reduce((s, d) => s + Number(d.amount || 0), 0);
          const remaining = list.reduce((s, d) => s + Number(d.remaining_balance ?? 0), 0);
          setDonStats({
            total,
            remaining,
            utilized: Math.max(0, total - remaining),
            cases: list.length,
          });
        }
      })
      .catch((err) => console.warn('Could not fetch donations:', err))
      .finally(() => {
        if (isMountedRef.current) setLoading((l) => ({ ...l, donations: false }));
      });

    const fetchRaised =
      typeof rescueAPI?.getMyRaised === 'function'
        ? rescueAPI.getMyRaised()
        : api.get('/v1/rescue/my-raised');

    const fetchResolved =
      typeof rescueAPI?.getMyResolved === 'function'
        ? rescueAPI.getMyResolved()
        : api.get('/v1/rescue/my-resolved');

    Promise.allSettled([
      postAPI.getMyContributions({ page: 1, limit: 50 }),
      fetchRaised,
      fetchResolved,
    ])
      .then(([contribRes, raisedRes, resolvedRes]) => {
        if (!isMountedRef.current) return;
        if (contribRes.status === 'fulfilled') {
          const list = contribRes.value?.data?.data?.posts || contribRes.value?.data?.posts || [];
          setRescues(Array.isArray(list) ? list : []);
        }
        if (raisedRes.status === 'fulfilled') {
          const raisedList = raisedRes.value?.data?.data?.rescues || [];
          setRaisedRescues(Array.isArray(raisedList) ? raisedList : []);
        }
        if (resolvedRes.status === 'fulfilled') {
          const resolvedList = resolvedRes.value?.data?.data?.rescues || [];
          setResolvedCases(Array.isArray(resolvedList) ? resolvedList : []);
        }
      })
      .catch((err) => console.warn('Could not fetch rescue records:', err))
      .finally(() => {
        if (isMountedRef.current) setLoading((l) => ({ ...l, rescues: false }));
      });
  }, []);

  useEffect(() => {
    const isMountedRef = { current: true };

    userAPI.getProfile()
      .then((res) => {
        if (!isMountedRef.current) return;
        const p = res.data?.data || res.data?.user || res.data;
        if (p) {
          setProfile(p);
          updateUser(p);
        }
      })
      .catch((err) => console.warn('Could not refresh profile from server:', err))
      .finally(() => {
        if (isMountedRef.current) setLoading((l) => ({ ...l, profile: false }));
      });

    fetchProfileRescuesAndDonations(isMountedRef);

    const onResolved = () => fetchProfileRescuesAndDonations(isMountedRef);
    window.addEventListener('helpit:rescue-resolved', onResolved);

    return () => {
      isMountedRef.current = false;
      window.removeEventListener('helpit:rescue-resolved', onResolved);
    };
  }, [updateUser, fetchProfileRescuesAndDonations]);

  const realBadges = [
    {
      id: 1,
      icon: 'ID',
      name: 'Verified Account',
      desc: profile?.is_verified
        ? 'Verified with registered phone and email'
        : 'Complete verification to mark your account verified',
      status: profile?.is_verified ? 'unlocked' : 'in_progress',
      tier: 'Verified',
      progress: profile?.is_verified ? 100 : 50,
    },
    {
      id: 2,
      icon: 'DONOR',
      name: 'Case Donor',
      desc: donStats.total > 0
        ? `Donated ${fmtINR(donStats.total)} across ${donStats.cases} payments`
        : 'Make a donation to help cover vet bills',
      status: donStats.total > 0 ? 'unlocked' : 'in_progress',
      tier: donStats.total >= 5000 ? 'Gold Supporter' : donStats.total > 0 ? 'Supporter' : null,
      progress: donStats.total > 0 ? 100 : 0,
    },
    {
      id: 3,
      icon: 'PLAN',
      name: 'Monthly Supporter',
      desc: profile?.is_monthly_donor
        ? `Monthly pledge active at ${fmtINR(profile.monthly_pledge_amount)}/month`
        : 'Set a monthly pledge for ongoing feeding and clinic costs',
      status: profile?.is_monthly_donor ? 'unlocked' : 'in_progress',
      tier: profile?.is_monthly_donor ? `${fmtINR(profile.monthly_pledge_amount)}/mo` : null,
      progress: profile?.is_monthly_donor ? 100 : 0,
    },
    {
      id: 4,
      icon: 'CASE',
      name: 'Rescue Supporter',
      desc: rescues.length > 0
        ? `Funded ${rescues.length} rescue cases`
        : 'Support a case on the feed to see it tracked here',
      status: rescues.length > 0 ? 'unlocked' : 'in_progress',
      tier: rescues.length >= 5 ? 'Regular Supporter' : rescues.length > 0 ? 'Supporter' : null,
      progress: Math.min(100, rescues.length * 20),
    },
  ];

  const actualRole = profile?.role ? String(profile.role).toUpperCase() : 'USER';
  const roleMeta = {
    admin: { label: 'ADMIN', tier: 'Operations Commander' },
    volunteer: { label: 'VOLUNTEER', tier: 'Emergency Dispatcher' },
    user: { label: 'USER', tier: 'Community Member' },
  }[String(profile?.role || '').toLowerCase()] ?? { label: actualRole, tier: 'Community Member' };

  const joinedYear = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : 'Member';

  const handleSave = useCallback((updated) => {
    setProfile((p) => ({ ...p, ...updated }));
    updateUser(updated);
  }, [updateUser]);

  const handleAvatarUploaded = useCallback((url) => {
    if (url) {
      setProfile((p) => ({ ...p, profile_picture: url }));
      updateUser({ profile_picture: url });
    }
  }, [updateUser]);

  const handlePledgeSave = useCallback((updated) => {
    setProfile((p) => ({ ...p, ...updated }));
    updateUser(updated);
  }, [updateUser]);

  const handleDeleted = useCallback(() => {
    logout();
    navigate('/');
  }, [logout, navigate]);

  const goTo = (path) => navigate(path);

  const activeRaisedRescues = raisedRescues.filter(
    (r) => String(r.status || '').toLowerCase() !== 'resolved'
  );
  const fundedPosts = rescues.filter(
    (r) => r.source_type !== 'rescue_resolution' && String(r.status || '').toLowerCase() !== 'resolved'
  );
  const totalMyRescuesCount = activeRaisedRescues.length + fundedPosts.length;

  const filteredResolvedCases = resolvedCases.filter((rc) => {
    if (resolvedFilter === 'raised') return rc.is_raiser;
    if (resolvedFilter === 'funded') return rc.is_donor;
    return true;
  });

  const tabDefs = [
    { id: 'rescues', label: `My Rescues (${totalMyRescuesCount})` },
    { id: 'resolved', label: `Resolved Cases (${resolvedCases.length})` },
    { id: 'donations', label: `Receipts (${donations.length})` },
    { id: 'settings', label: 'Settings & Notifications' },
  ];

  return (
    <AppLayout onOpenSos={() => goTo('/feed')}>
      <div className="space-y-6 max-w-5xl mx-auto pb-12 select-none">

        {/* ── 1. Hero Profile Card (Refined to match HelpIt Theme) ─────────── */}
        <div className="bg-white rounded-2xl p-6 sm:p-7 border border-black/8 shadow-xs relative">

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            {/* Left: Avatar & Meta */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              {/* Avatar with ring and edit camera button */}
              <div className="relative shrink-0">
                <div className="w-24 h-24 rounded-2xl overflow-hidden bg-neutral-100 border border-black/10 relative group">
                  {profile?.profile_picture ? (
                    <img
                      src={resolveMediaUrl(profile.profile_picture)}
                      alt={profile.name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-full h-full bg-[#22171a] text-white font-semibold text-3xl flex items-center justify-center">
                      {profile?.name?.[0]?.toUpperCase() || 'U'}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => setModal('avatar')}
                  className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white flex items-center justify-center shadow-xs active:scale-[0.98] transition-colors border-2 border-white cursor-pointer"
                  title="Change photo"
                >
                  <Camera className="w-4 h-4" strokeWidth={1.75} />
                </button>

                {profile?.is_verified && (
                  <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-md bg-[#22171a] text-white flex items-center justify-center shadow-xs border-2 border-white" title="Verified Identity">
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </div>
                )}
              </div>

              {/* Name, Badges & Meta Info */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-semibold text-neutral-900 tracking-tight">
                    {profile?.name || 'RescuePulse Citizen'}
                  </h1>
                  <span className={`px-2.5 py-0.5 rounded-md text-xs font-medium capitalize ${String(profile?.role).toLowerCase() === 'admin'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : String(profile?.role).toLowerCase() === 'volunteer'
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-[#22171a]/10 text-[#22171a] border border-[#22171a]/20'
                    }`}>
                    {actualRole}
                  </span>
                  {profile?.is_verified && (
                    <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#22171a]/10 text-[#22171a] border border-[#22171a]/20 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#22171a]" strokeWidth={1.75} />
                      Verified
                    </span>
                  )}
                </div>

                <p className="text-xs font-medium text-[#22171a]">
                  {roleMeta.tier}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-50 text-neutral-700 text-xs font-medium border border-black/8">
                    <Calendar className="w-3.5 h-3.5 text-neutral-500" strokeWidth={1.5} />
                    <span className="font-mono tabular-nums">Member since {joinedYear}</span>
                  </span>
                  {profile?.email && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-50 text-neutral-700 text-xs font-medium border border-black/8">
                      <Mail className="w-3.5 h-3.5 text-neutral-500" strokeWidth={1.5} />
                      {profile.email}
                    </span>
                  )}
                  {profile?.phone && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-50 text-neutral-700 text-xs font-mono tabular-nums font-medium border border-black/8">
                      <Phone className="w-3.5 h-3.5 text-neutral-500" strokeWidth={1.5} />
                      {profile.phone}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-50 text-neutral-700 text-xs font-medium border border-black/8">
                    <MapPin className="w-3.5 h-3.5 text-[#9e4760]" strokeWidth={1.5} />
                    <span className="font-mono tabular-nums">
                      {profile?.latitude && profile?.longitude
                        ? `GPS: ${Number(profile.latitude).toFixed(2)}, ${Number(profile.longitude).toFixed(2)}`
                        : 'Raipur, Chhattisgarh'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#22171a]/10 text-[#22171a] text-xs font-medium border border-[#22171a]/20 capitalize">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22171a]" />
                    Account: {profile?.account_status ?? 'active'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Actions Cluster */}
            <div className="flex flex-wrap md:flex-col items-stretch gap-2.5 w-full md:w-auto shrink-0 pt-2 md:pt-0">
              {profile?.is_one_hour_hero && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-600" />
                    <span className="text-xs font-semibold text-amber-900">One-Hour Hero</span>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-amber-900 bg-white px-2 py-0.5 rounded-md border border-amber-200">
                    {sprintTime}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2 w-full">
                <button
                  onClick={() => goTo('/feed')}
                  className="flex-1 md:flex-initial px-4 py-2 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-semibold active:scale-[0.98] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4" strokeWidth={1.75} />
                  <span>Open Feed</span>
                </button>

                <button
                  onClick={() => setModal('pledge')}
                  className="flex-1 md:flex-initial px-4 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold active:scale-[0.98] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Repeat className="w-4 h-4" strokeWidth={1.75} />
                  <span>Monthly Pledge</span>
                </button>

                {String(profile?.role || '').toLowerCase() === 'user' && (
                  profile?.volunteer_status === 'pending' ? (
                    <span className="px-3.5 py-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium flex items-center justify-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-700" strokeWidth={1.75} />
                      <span>Volunteer Pending</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => setModal('volunteer')}
                      className="flex-1 md:flex-initial px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold active:scale-[0.98] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Ambulance className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                      <span>{profile?.volunteer_status === 'rejected' ? 'Re-Apply Volunteer' : 'Become a Volunteer'}</span>
                    </button>
                  )
                )}

                <button
                  onClick={() => setModal('edit')}
                  className="px-3 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border border-black/8 text-xs font-medium active:scale-[0.98] transition-colors flex items-center justify-center cursor-pointer"
                  title="Edit profile"
                >
                  <Edit3 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>

          {/* Active Monthly Donor Banner */}
          {profile?.is_monthly_donor && (
            <div className="mt-5 p-3 rounded-xl bg-neutral-50 border border-black/8 text-[#22171a] text-xs font-medium flex items-center gap-2">
              <Repeat className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
              <span>Active Monthly Donor · Supporting ongoing rescues with <span className="font-mono tabular-nums font-semibold">{fmtINR(profile.monthly_pledge_amount)}/month</span></span>
            </div>
          )}

          {/* Volunteer Application Status Banner for regular users */}
          {String(profile?.role || '').toLowerCase() === 'user' && profile?.volunteer_status === 'pending' && (
            <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-700 shrink-0" strokeWidth={1.75} />
              <span>Your volunteer application is pending admin verification. Your account remains a standard User until approved.</span>
            </div>
          )}
          {String(profile?.role || '').toLowerCase() === 'user' && profile?.volunteer_status === 'rejected' && (
            <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-2">
              <span>Your previous volunteer application was not approved. You remain a standard User and may re-apply.</span>
              <button
                type="button"
                onClick={() => setModal('volunteer')}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium shrink-0 cursor-pointer transition-colors"
              >
                Re-Apply
              </button>
            </div>
          )}
        </div>

        {/* ── 2. Real Stats Row ────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Rescues Contributed */}
          <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500">Rescues contributed</span>
              <div className="w-8 h-8 rounded-lg bg-neutral-100 text-[#22171a] border border-black/8 flex items-center justify-center"><Heart className="w-4 h-4" strokeWidth={1.75} /></div>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold font-mono tabular-nums text-neutral-900 tracking-tight">{rescues.length}</span>
                <span className="text-xs font-medium text-neutral-500">cases</span>
              </div>
              <p className="text-xs text-neutral-600 mt-0.5">
                {rescues.length > 0 ? `${rescues.length} recoveries supported` : 'No contributions yet'}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/8 flex items-center justify-between text-xs">
              <span className="text-[#22171a] font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} /> Logged on Ledger
              </span>
              <span className="text-neutral-500 font-medium">Verified</span>
            </div>
          </div>

          {/* Card 2: Total Donated */}
          <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500">Total donated</span>
              <div className="w-8 h-8 rounded-lg bg-neutral-100 text-[#22171a] border border-black/8 flex items-center justify-center"><Receipt className="w-4 h-4" strokeWidth={1.75} /></div>
            </div>
            <div className="mt-3">
              <span className="text-3xl font-semibold font-mono tabular-nums text-neutral-900 tracking-tight">{fmtINR(donStats.total)}</span>
              <p className="text-xs text-neutral-600 mt-0.5">Across {donStats.cases} successful payments</p>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs bg-neutral-50 border border-black/8 rounded-lg px-2.5 py-1.5">
                <span className="text-neutral-600 font-medium">
                  Remaining: <strong className="font-mono tabular-nums text-[#22171a]">{fmtINR(donStats.remaining)}</strong>
                </span>
                <span className="text-neutral-600 font-medium">
                  Used: <strong className="font-mono tabular-nums text-[#9e4760]">{fmtINR(donStats.utilized)}</strong>
                </span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-black/8 flex items-center justify-between text-xs">
              <span className="text-[#22171a] font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} /> Payment Captured
              </span>
              <span className="text-neutral-500 font-medium">100% Direct</span>
            </div>
          </div>

          {/* Card 3: Monthly Pledge */}
          <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500">Monthly pledge</span>
              <div className="w-8 h-8 rounded-lg bg-neutral-100 text-[#22171a] border border-black/8 flex items-center justify-center"><Repeat className="w-4 h-4" strokeWidth={1.75} /></div>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold font-mono tabular-nums text-neutral-900 tracking-tight">
                  {profile?.is_monthly_donor ? fmtINR(profile.monthly_pledge_amount) : '₹0'}
                </span>
                <span className="text-xs font-medium text-neutral-500">/mo</span>
              </div>
              <p className="text-xs text-neutral-600 mt-0.5">
                {profile?.is_monthly_donor ? 'Recurring automated care' : 'No active recurring pledge'}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/8 flex items-center justify-between text-xs">
              <span className={`font-medium flex items-center gap-1.5 ${profile?.is_monthly_donor ? 'text-[#22171a]' : 'text-neutral-500'}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${profile?.is_monthly_donor ? 'bg-[#22171a]' : 'bg-neutral-400'}`} />
                {profile?.is_monthly_donor ? 'Pledge Active' : 'Not Pledged'}
              </span>
              <button onClick={() => setModal('pledge')} className="text-[#22171a] font-semibold hover:underline cursor-pointer">
                Update
              </button>
            </div>
          </div>

          {/* Card 4: Account Standing */}
          <div className="bg-white rounded-2xl p-5 border border-black/8 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500">Account standing</span>
              <div className="w-8 h-8 rounded-lg bg-neutral-100 text-[#22171a] border border-black/8 flex items-center justify-center"><Shield className="w-4 h-4" strokeWidth={1.75} /></div>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-semibold text-neutral-900 tracking-tight">
                {profile?.is_verified ? 'Verified Citizen' : 'Pending Verification'}
              </span>
              <p className="text-xs text-neutral-600 mt-0.5">
                {profile?.is_verified ? 'Full dispatch privileges' : 'Verify mobile for field alerts'}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/8 flex items-center justify-between text-xs">
              <span className="text-neutral-600 font-medium capitalize">Role: {profile?.role || 'User'}</span>
              <span className="text-[#22171a] font-medium">Active</span>
            </div>
          </div>
        </div>

        {/* ── 3. Achievements & Field Milestones ───────────────────────────── */}
        <div className="bg-white rounded-2xl p-6 sm:p-7 border border-black/8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 tracking-tight">Account Milestones</h2>
              <p className="text-xs text-neutral-500 mt-0.5">Milestones based on your activity and donations.</p>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-[#22171a]/10 text-[#22171a] text-xs font-mono tabular-nums font-medium self-start sm:self-auto border border-[#22171a]/20">
              {realBadges.filter((b) => b.status === 'unlocked').length} of {realBadges.length} Earned
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {realBadges.map((b) => {
              const isUnlocked = b.status === 'unlocked';
              return (
                <div
                  key={b.id}
                  className={`p-4 rounded-xl border transition-colors flex flex-col justify-between ${isUnlocked
                    ? 'bg-neutral-50 border-black/10'
                    : 'bg-white border-black/8 opacity-70'
                    }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-[11px] font-mono font-semibold shrink-0 border ${isUnlocked ? 'bg-[#22171a]/10 text-[#22171a] border-[#22171a]/20' : 'bg-neutral-100 text-neutral-500 border-black/8'
                      }`}>
                      {b.icon}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-neutral-900 truncate">{b.name}</h4>
                      <p className="text-[11px] text-neutral-600 leading-tight mt-0.5 line-clamp-2">{b.desc}</p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-black/8">
                    {isUnlocked ? (
                      <span className="text-[11px] font-medium text-[#22171a] bg-white px-2 py-0.5 rounded-md border border-[#22171a]/25 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-[#22171a]" strokeWidth={1.75} />
                        Earned · {b.tier || 'Active'}
                      </span>
                    ) : (
                      <div>
                        <div className="w-full bg-neutral-200 rounded-full h-1.5 overflow-hidden">
                          <div className="bg-[#22171a] h-1.5 rounded-full" style={{ width: `${b.progress}%` }} />
                        </div>
                        <p className="text-[11px] font-mono tabular-nums font-medium text-neutral-500 text-right mt-1">{b.progress}% Complete</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── 4. Tabs & History Stream ─────────────────────────────────────── */}
        <div className="bg-white rounded-2xl p-6 sm:p-7 border border-black/8 shadow-xs">
          {/* Tab Navigation */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pb-5 border-b border-black/8">
            <div className="flex items-center gap-1.5 p-1 bg-neutral-100 rounded-xl border border-black/8 overflow-x-auto">
              {tabDefs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${isActive ? 'bg-white text-neutral-900 shadow-xs border border-black/8' : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-neutral-600">
              <span className="w-2 h-2 rounded-full bg-[#22171a]" />
              <span>Synced with ledger</span>
            </div>
          </div>

          {/* Tab Pane Content */}
          <div className="pt-6">
            {/* My Rescues */}
            {activeTab === 'rescues' && (
              loading.rescues ? (
                <div className="py-12 text-center text-neutral-600 text-xs font-medium">
                  <div className="w-7 h-7 border-2 border-[#22171a] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                  Fetching your rescues &amp; funded cases from server…
                </div>
              ) : totalMyRescuesCount === 0 ? (
                <div className="py-12 text-center border border-dashed border-black/15 bg-neutral-50 rounded-xl p-6 space-y-3">
                  <p className="text-sm font-semibold text-neutral-900">No rescue records yet</p>
                  <p className="text-xs text-neutral-600 max-w-sm mx-auto">
                    Browse active cases on the Live Feed to contribute or submit an emergency request.
                  </p>
                  <button
                    onClick={() => goTo('/feed')}
                    className="px-4 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Open Live Feed
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Section A: Active Rescue Cases Raised by User (Resolved cases live in Resolved Cases tab) */}
                  {activeRaisedRescues.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-neutral-900">
                          My Active Rescue Requests <span className="font-mono tabular-nums text-neutral-500">({activeRaisedRescues.length})</span>
                        </h3>
                        <span className="text-xs text-neutral-500">
                          Ongoing SOS cases reported by you (settled ones appear in Resolved Cases)
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {activeRaisedRescues.map((r) => (
                          <RescueCard
                            key={r.id}
                            onOpenLightbox={(imgs, title) => setLightboxData({ images: imgs, title })}
                            r={{
                              ...r,
                              content: r.admin_remarks || r.description,
                              my_contribution_amount: r.total_expense > 0 ? r.total_expense : 0,
                              created_at: r.created_at,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Section B: Community Expense Posts Funded by User's Donations */}
                  {fundedPosts.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-neutral-900">
                          My Funded Expense Posts <span className="font-mono tabular-nums text-neutral-500">({fundedPosts.length})</span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => goTo('/funded-rescues')}
                          className="text-xs font-medium text-[#22171a] hover:underline cursor-pointer"
                        >
                          Open full funded rescues feed →
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {fundedPosts.map((r) => (
                          <RescueCard
                            key={r.id}
                            r={r}
                            onOpenLightbox={(imgs, title) => setLightboxData({ images: imgs, title })}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            {/* Resolved Cases (Raised by user OR funded by user's money) */}
            {activeTab === 'resolved' && (
              loading.rescues ? (
                <div className="py-12 text-center text-neutral-600 text-xs font-medium">
                  <div className="w-7 h-7 border-2 border-[#22171a] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                  Fetching resolved rescue cases…
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        Settled &amp; Resolved Cases <span className="font-mono tabular-nums text-neutral-500">({filteredResolvedCases.length})</span>
                      </h3>
                      <p className="text-xs text-neutral-500">
                        Includes cases you raised and cases settled using your donated funds
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[
                        { id: 'all', label: `All (${resolvedCases.length})` },
                        { id: 'raised', label: `Raised by Me (${resolvedCases.filter((r) => r.is_raiser).length})` },
                        { id: 'funded', label: `My Money Used (${resolvedCases.filter((r) => r.is_donor).length})` },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setResolvedFilter(f.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            resolvedFilter === f.id
                              ? 'bg-[#22171a] text-white'
                              : 'bg-neutral-100 text-neutral-700 border border-black/8 hover:bg-neutral-200'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredResolvedCases.length === 0 ? (
                    <div className="py-12 text-center border border-dashed border-black/15 bg-neutral-50 rounded-xl p-6 space-y-2">
                      <p className="text-sm font-semibold text-neutral-900">No resolved cases yet</p>
                      <p className="text-xs text-neutral-600 max-w-md mx-auto">
                        Once an admin settles a rescue case you reported or uses your donations for a case, it will appear here with tagged donor details.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredResolvedCases.map((r) => (
                        <RescueCard
                          key={r.id}
                          r={r}
                          onOpenLightbox={(imgs, title) => setLightboxData({ images: imgs, title })}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )
            )}

            {/* Impact Receipts */}
            {activeTab === 'donations' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-neutral-50 border border-black/8 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-neutral-900">Subscriptions &amp; Official PDF Receipts</p>
                    <p className="text-xs text-neutral-600">Manage your recurring care plans or download official PDF receipts and invoices.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => goTo('/subscriptions')}
                      className="px-3 py-1.5 rounded-lg bg-[#22171a] hover:bg-[#2a181c] text-white text-xs font-medium cursor-pointer transition-colors"
                    >
                      Care Plans
                    </button>
                    <button
                      type="button"
                      onClick={() => goTo('/my-subscription')}
                      className="px-3 py-1.5 rounded-lg bg-white border border-black/10 hover:bg-neutral-100 text-neutral-700 text-xs font-medium cursor-pointer transition-colors"
                    >
                      My Subscription
                    </button>
                    <button
                      type="button"
                      onClick={() => goTo('/payments')}
                      className="px-3 py-1.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      My Payments &amp; PDFs
                    </button>
                  </div>
                </div>
                {loading.donations ? (
                  <div className="py-12 text-center text-neutral-600 text-xs font-medium">
                    <div className="w-7 h-7 border-2 border-[#22171a] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                    Fetching donation history from database…
                  </div>
                ) : donations.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-black/15 bg-neutral-50 rounded-xl p-6 space-y-3">
                    <p className="text-sm font-semibold text-neutral-900">No donations recorded yet</p>
                    <p className="text-xs text-neutral-600 max-w-sm mx-auto">
                      Your contributions directly fund medical recovery, surgery kits, and shelter food.
                    </p>
                    <button
                      onClick={() => goTo('/feed')}
                      className="px-4 py-2 rounded-lg bg-[#9e4760] hover:bg-[#85384f] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Donate via Feed
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {donations.map((d) => (
                      <DonationRow key={d.id || d.donation_id} d={d} />
                    ))}
                    <div className="p-4 rounded-xl bg-neutral-50 border border-black/8 flex items-center justify-between text-xs font-semibold text-neutral-900">
                      <span>Total lifetime donated</span>
                      <span className="text-sm font-mono tabular-nums text-[#22171a]">{fmtINR(donStats.total)}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Settings & Notifications */}
            {activeTab === 'settings' && (
              <div className="space-y-6 max-w-2xl">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 mb-1">Notification Preferences</h3>
                  <p className="text-xs text-neutral-500 mb-3">Saved locally to this device</p>
                  <div className="space-y-2.5">
                    {NOTIF_PREFS.map((pref) => (
                      <NotifToggleRow key={pref.key} pref={pref} />
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-black/8">
                  <h3 className="text-sm font-semibold text-neutral-900 mb-1">Account &amp; Security</h3>
                  <p className="text-xs text-neutral-500 mb-3">Manage profile, password, and monthly pledge settings</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      onClick={() => setModal('edit')}
                      className="p-3.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-black/8 text-left text-xs font-medium text-neutral-800 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <User className="w-4 h-4 text-neutral-500" strokeWidth={1.75} />
                        Edit Profile Details
                      </span>
                      <ChevronRight className="w-4 h-4 text-neutral-400" />
                    </button>

                    <button
                      onClick={() => setModal('password')}
                      className="p-3.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-black/8 text-left text-xs font-medium text-neutral-800 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-neutral-500" strokeWidth={1.75} />
                        Change Password
                      </span>
                      <ChevronRight className="w-4 h-4 text-neutral-400" />
                    </button>

                    <button
                      onClick={() => setModal('pledge')}
                      className="p-3.5 rounded-xl bg-[#22171a]/10 hover:bg-[#22171a]/15 border border-[#22171a]/20 text-left text-xs font-medium text-[#22171a] flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Repeat className="w-4 h-4 text-[#9e4760]" strokeWidth={1.75} />
                        Monthly Pledge Settings
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#22171a]" />
                    </button>

                    <button
                      onClick={() => setModal('delete')}
                      className="p-3.5 rounded-xl bg-rose-50 hover:bg-rose-100/70 border border-rose-200 text-left text-xs font-medium text-rose-700 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Trash2 className="w-4 h-4 text-rose-600" strokeWidth={1.75} />
                        Delete Account
                      </span>
                      <ChevronRight className="w-4 h-4 text-rose-500" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Dialog Modals ──────────────────────────────────────────────────── */}
      {modal === 'edit' && <EditProfileModal user={profile} onClose={() => setModal(null)} onSave={handleSave} />}
      {modal === 'avatar' && <UploadAvatarModal onClose={() => setModal(null)} onUploaded={handleAvatarUploaded} />}
      {modal === 'password' && <ChangePasswordModal onClose={() => setModal(null)} />}
      {modal === 'pledge' && <MonthlyPledgeModal user={profile} onClose={() => setModal(null)} onSave={handlePledgeSave} />}
      {modal === 'delete' && <DeleteAccountModal onClose={() => setModal(null)} onDeleted={handleDeleted} />}
      {modal === 'volunteer' && <ApplyVolunteerModal user={profile} onClose={() => setModal(null)} onApplied={handleSave} />}
      {lightboxData && (
        <ImageLightbox
          images={lightboxData.images}
          title={lightboxData.title}
          onClose={() => setLightboxData(null)}
        />
      )}
    </AppLayout>
  );
}

function ApplyVolunteerModal({ user, onClose, onApplied }) {
  const [phone, setPhone] = useState(
    user?.phone ? String(user.phone).replace(/\D/g, '').slice(-10) : ''
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (!/^[0-9]{10}$/.test(cleanPhone)) {
      setErr('A valid 10-digit mobile number is mandatory to apply as a volunteer.');
      return;
    }
    setSaving(true);
    setErr('');
    try {
      const res = await volunteerAPI.apply({ phone: cleanPhone });
      const updated = res.data?.data || { volunteer_status: 'pending', phone: cleanPhone };
      onApplied({
        volunteer_status: updated.volunteer_status || 'pending',
        phone: updated.phone || cleanPhone,
      });
      onClose();
    } catch (e2) {
      setErr(e2.response?.data?.message || 'Failed to submit volunteer application.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white border border-black/8 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-black/8 pb-3">
          <div>
            <h3 className="text-base font-semibold text-neutral-900">Apply for Volunteer Role</h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Your role stays <strong>User</strong> until an admin verifies your application.
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-600 hover:text-neutral-900 flex items-center justify-center text-base font-medium cursor-pointer transition-colors">×</button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">10-digit contact number *</label>
            <input
              type="tel"
              inputMode="numeric"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="9876543210"
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-neutral-50 border border-black/10 rounded-lg outline-none focus:border-[#22171a]"
            />
          </div>

          {err && <p className="text-xs text-red-600 font-medium">{err}</p>}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-[#9e4760] hover:bg-[#85384f] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {saving ? 'Submitting…' : 'Submit Application'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-black/8 text-neutral-700 text-xs font-medium cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
