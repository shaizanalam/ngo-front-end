import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { X, MapPin, CheckCircle, UserPlus, WarningCircle } from '@phosphor-icons/react';
import { GlassCard, GlassButton } from '@/components/ui/liquid-glass-shell';
import { volunteerAPI } from '../services/api';
import useAuthStore from '../store/authStore';

export function VolunteerModal({ open, onClose }) {
  const navigate = useNavigate();
  const { user, isAuthenticated, updateUser } = useAuthStore();
  const isLoggedInUser = Boolean(isAuthenticated && user);

  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState(
    user?.phone ? String(user.phone).replace(/\D/g, '').slice(-10) : ''
  );
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [coords, setCoords] = React.useState({ lat: '', lng: '' });
  const [gpsStatus, setGpsStatus] = React.useState('');
  const [detectingGps, setDetectingGps] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [successInfo, setSuccessInfo] = React.useState(null);

  const resetAndClose = React.useCallback(() => {
    setSuccessInfo(null);
    setError('');
    onClose();
  }, [onClose]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') resetAndClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, resetAndClose]);

  if (!open) return null;

  const handleShareGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by your browser.');
      return;
    }
    setDetectingGps(true);
    setGpsStatus('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        setCoords({ lat: String(pos.coords.latitude), lng: String(pos.coords.longitude) });
        setGpsStatus(`GPS attached (${lat}, ${lng})`);
        setDetectingGps(false);
      },
      () => {
        setGpsStatus('Unable to access GPS. You can still submit without it.');
        setDetectingGps(false);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanPhone = String(mobile || '').replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (!isLoggedInUser) {
      if (fullName.trim().length < 3) {
        setError('Full Name must be at least 3 characters.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Please enter a valid email address.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (isLoggedInUser) {
        const res = await volunteerAPI.apply({ phone: cleanPhone });
        const updated = res.data?.data;
        updateUser({
          volunteer_status: updated?.volunteer_status || 'pending',
          ...(updated?.phone ? { phone: updated.phone } : {}),
        });
        setSuccessInfo({
          message:
            res.data?.message ||
            'Volunteer application submitted. An admin needs to verify your account before volunteer access turns on.',
          userId: null,
        });
      } else {
        const payload = {
          name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: cleanPhone,
          password,
          ...(coords.lat && coords.lng
            ? { latitude: Number(coords.lat), longitude: Number(coords.lng) }
            : {}),
        };
        const res = await volunteerAPI.register(payload);
        const uid = res.data?.userId || res.data?.data?.id;
        setSuccessInfo({
          message:
            res.data?.message ||
            'Application submitted. Verify your email OTP — your account stays a standard User until admin approval.',
          userId: uid,
        });
      }
    } catch (err) {
      const data = err.response?.data;
      setError(data?.message || err.message || 'Could not submit volunteer application.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="volunteer-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
    >
      <GlassCard className="w-full max-w-lg p-6 rounded-2xl shadow-2xl max-h-[90dvh] overflow-y-auto bg-[var(--white)]">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-[10px] grid place-items-center bg-[var(--rose)] border border-[var(--border)] text-[var(--berry)]">
              <UserPlus size={18} weight="regular" />
            </span>
            <div>
              <h2 id="volunteer-modal-title" className="text-base font-semibold tracking-tight text-[var(--ink)]">
                Apply to become a volunteer
              </h2>
              <p className="text-xs text-[var(--ink-2)] mt-0.5">
                Accounts remain standard User role until an admin verifies your application.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close dialog"
            className="w-9 h-9 rounded-[10px] grid place-items-center text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] transition-colors cursor-pointer"
          >
            <X size={16} weight="regular" />
          </button>
        </div>

        {successInfo ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl grid place-items-center bg-[var(--lime)] text-[var(--ink)] border border-[var(--border)]">
              <CheckCircle size={24} weight="regular" />
            </div>
            <h3 className="text-lg font-medium text-[var(--ink)]">Application submitted</h3>
            <p className="text-sm text-[var(--ink-2)] max-w-sm mx-auto leading-relaxed">
              {successInfo.message}
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-2">
              {successInfo.userId ? (
                <GlassButton
                  type="button"
                  variant="lime"
                  onClick={() => {
                    const uid = successInfo.userId;
                    resetAndClose();
                    navigate(`/verify-otp?userId=${uid}`);
                  }}
                >
                  Verify Email OTP
                </GlassButton>
              ) : (
                <GlassButton
                  type="button"
                  variant="lime"
                  onClick={() => {
                    resetAndClose();
                    navigate('/profile');
                  }}
                >
                  View Profile Status
                </GlassButton>
              )}
              <GlassButton type="button" variant="glass" onClick={resetAndClose}>
                Done
              </GlassButton>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
              >
                <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {!isLoggedInUser && (
              <div className="space-y-1.5">
                <label htmlFor="vol-name" className="block text-xs font-medium text-[var(--ink)]">
                  Full Name <span className="text-[var(--berry)]">*</span>
                </label>
                <input
                  id="vol-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="rp-input"
                />
              </div>
            )}

            <div className={`grid grid-cols-1 ${!isLoggedInUser ? 'sm:grid-cols-2' : ''} gap-3`}>
              {!isLoggedInUser && (
                <div className="space-y-1.5">
                  <label htmlFor="vol-email" className="block text-xs font-medium text-[var(--ink)]">
                    Email <span className="text-[var(--berry)]">*</span>
                  </label>
                  <input
                    id="vol-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="rp-input"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="vol-mobile" className="block text-xs font-medium text-[var(--ink)]">
                  10-Digit Mobile <span className="text-[var(--berry)]">*</span>
                </label>
                <input
                  id="vol-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                  className="rp-input tabular-nums"
                />
              </div>
            </div>

            {!isLoggedInUser && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="vol-pw" className="block text-xs font-medium text-[var(--ink)]">
                    Password <span className="text-[var(--berry)]">*</span>
                  </label>
                  <input
                    id="vol-pw"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="rp-input"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="vol-pw2" className="block text-xs font-medium text-[var(--ink)]">
                    Confirm Password <span className="text-[var(--berry)]">*</span>
                  </label>
                  <input
                    id="vol-pw2"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="rp-input"
                  />
                </div>
              </div>
            )}

            {!isLoggedInUser && (
              <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-[var(--ink)] flex items-center gap-1.5">
                    <MapPin size={14} weight="regular" className="text-[var(--berry)]" />
                    <span>Your Location (Optional)</span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-2)]">
                    {gpsStatus || 'Helps route nearby distress alerts to you.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleShareGps}
                  disabled={detectingGps}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[var(--white)] border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:border-[var(--ink)]/30 cursor-pointer disabled:opacity-50"
                >
                  <MapPin size={13} weight="regular" />
                  <span>{detectingGps ? 'Locating...' : coords.lat ? 'GPS Attached' : 'Share GPS'}</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <GlassButton type="button" variant="glass" onClick={resetAndClose}>
                Cancel
              </GlassButton>
              <GlassButton type="submit" variant="lime" disabled={loading}>
                {loading ? 'Submitting...' : 'Submit Application'}
              </GlassButton>
            </div>
          </form>
        )}
      </GlassCard>
    </div>
  );
}
