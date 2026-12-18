import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeSlash,
  EnvelopeSimple,
  LockKey,
  WarningCircle,
  CheckCircle,
} from '@phosphor-icons/react';
import useAuthStore from '../../store/authStore';
import { authAPI, userAPI } from '@/services/api';
import { detectAndSyncUserLocation, syncProfileLocationBaseline } from '@/utils/locationSync';
import { AuthLayout } from '@/components/AuthLayout';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LoginPage = () => {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const updateUser = useAuthStore((s) => s.updateUser);

  // 'password' | 'otp'
  const [authMode, setAuthMode] = useState('password');

  // Password login state
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);

  // Email OTP login state
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpStep, setOtpStep] = useState('email'); // 'email' | 'code'
  const [cooldown, setCooldown] = useState(0);

  // Feedback & validation state
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);

  const otpEmailRef = useRef(null);
  const otpInputRef = useRef(null);
  const identifierRef = useRef(null);
  const passwordRef = useRef(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const completeLogin = async (data) => {
    login(data.user, data.accessToken);
    let activeProfile = data.user;

    try {
      const profileRes = await userAPI.getProfile();
      const fullProfile = profileRes.data?.data || profileRes.data?.user || profileRes.data;
      if (fullProfile) {
        updateUser(fullProfile);
        activeProfile = fullProfile;
      }
    } catch (profileErr) {
      console.warn('Could not prefetch profile during login:', profileErr);
    }

    syncProfileLocationBaseline(activeProfile);
    void detectAndSyncUserLocation();

    navigate('/feed', { replace: true });
  };

  const validateField = (name, value) => {
    const trimmed = String(value || '').trim();
    if (name === 'otpEmail') {
      if (!trimmed) return 'Please enter your email address.';
      if (!EMAIL_RE.test(trimmed)) return 'Enter an email address in the format you@example.com.';
      return '';
    }
    if (name === 'otpCode') {
      if (!trimmed) return 'Please enter the 6-digit OTP.';
      if (!/^\d{6}$/.test(trimmed)) return 'Enter the 6-digit numeric code from your email.';
      return '';
    }
    if (name === 'identifier') {
      if (!trimmed) return 'Please enter your email or 10-digit phone number.';
      return '';
    }
    if (name === 'password') {
      if (!value) return 'Please enter your password.';
      return '';
    }
    return '';
  };

  const handleFieldBlur = (name, value) => {
    if (!touched[name]) return;
    const msg = validateField(name, value);
    setFieldErrors((prev) => ({ ...prev, [name]: msg }));
  };

  const switchMode = (nextMode) => {
    if (nextMode === authMode) return;
    setAuthMode(nextMode);
    setError('');
    setStatusMessage('');
    setFieldErrors({});
    setTouched({});

    if (nextMode === 'password' && !form.identifier && otpEmail) {
      setForm((prev) => ({ ...prev, identifier: otpEmail }));
    } else if (nextMode === 'otp' && !otpEmail && EMAIL_RE.test(form.identifier.trim())) {
      setOtpEmail(form.identifier.trim());
    }
  };

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setTouched((prev) => ({ ...prev, [name]: true }));
    setError('');
    if (fieldErrors[name]) {
      const nextErr = validateField(name, value);
      setFieldErrors((prev) => ({ ...prev, [name]: nextErr }));
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');

    const idErr = validateField('identifier', form.identifier);
    const pwErr = validateField('password', form.password);
    if (idErr || pwErr) {
      setTouched((prev) => ({ ...prev, identifier: true, password: true }));
      setFieldErrors((prev) => ({ ...prev, identifier: idErr, password: pwErr }));
      if (idErr) identifierRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const response = await authAPI.login(form.identifier, form.password);
      await completeLogin(response.data);
    } catch (err) {
      const res = err.response;
      const data = res?.data || {};

      if (res?.status === 403 && data.requiresVerification && data.userId) {
        navigate(`/verify-otp?userId=${data.userId}`, { replace: true });
        return;
      }

      setError(data.message || err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpEmailChange = (e) => {
    const val = e.target.value;
    setOtpEmail(val);
    setTouched((prev) => ({ ...prev, otpEmail: true }));
    setError('');
    if (fieldErrors.otpEmail) {
      setFieldErrors((prev) => ({ ...prev, otpEmail: validateField('otpEmail', val) }));
    }
  };

  const handleOtpCodeChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtpCode(digits);
    setTouched((prev) => ({ ...prev, otpCode: true }));
    setError('');
    if (fieldErrors.otpCode) {
      setFieldErrors((prev) => ({ ...prev, otpCode: validateField('otpCode', digits) }));
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');

    const emailErr = validateField('otpEmail', otpEmail);
    if (emailErr) {
      setTouched((prev) => ({ ...prev, otpEmail: true }));
      setFieldErrors((prev) => ({ ...prev, otpEmail: emailErr }));
      otpEmailRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const response = await authAPI.requestLoginOTP(otpEmail);
      const data = response.data;
      setOtpStep('code');
      setOtpCode('');
      setFieldErrors((prev) => ({ ...prev, otpCode: '' }));
      setCooldown(data?.cooldownSeconds || 60);
      setStatusMessage(data?.message || `We sent a 6-digit OTP to ${otpEmail.trim().toLowerCase()}.`);
      setTimeout(() => otpInputRef.current?.focus(), 0);
    } catch (err) {
      const res = err.response;
      const data = res?.data || {};
      if (res?.status === 429) {
        setCooldown(60);
      }
      setError(data.message || err.message || 'Could not send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    setStatusMessage('');
    setResendLoading(true);
    try {
      const response = await authAPI.requestLoginOTP(otpEmail);
      const data = response.data;
      setCooldown(data?.cooldownSeconds || 60);
      setOtpCode('');
      setStatusMessage(data?.message || 'A new OTP has been sent to your email.');
      otpInputRef.current?.focus();
    } catch (err) {
      const res = err.response;
      const data = res?.data || {};
      if (res?.status === 429) {
        setCooldown(60);
      }
      setError(data.message || err.message || 'Could not resend OTP.');
    } finally {
      setResendLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');

    const codeErr = validateField('otpCode', otpCode);
    if (codeErr) {
      setTouched((prev) => ({ ...prev, otpCode: true }));
      setFieldErrors((prev) => ({ ...prev, otpCode: codeErr }));
      otpInputRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const response = await authAPI.verifyLoginOTP(otpEmail, otpCode);
      await completeLogin(response.data);
    } catch (err) {
      const data = err.response?.data || {};
      setError(data.message || err.message || 'Invalid or expired OTP. Please try again.');
      otpInputRef.current?.focus();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="RescuePulse">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
        >
          <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--paper-deep)] border border-[var(--border)] text-xs text-[var(--ink)]"
        >
          <CheckCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-[var(--berry)]" />
          <span>{statusMessage}</span>
        </div>
      )}

      {authMode === 'password' ? (
        <form onSubmit={handlePasswordSubmit} className="space-y-3" noValidate>
          <div>
            <input
              ref={identifierRef}
              id="login-identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              aria-label="Email or 10-digit phone"
              value={form.identifier}
              onChange={handlePasswordChange}
              onBlur={() => handleFieldBlur('identifier', form.identifier)}
              placeholder="Email or phone"
              className="rp-input"
            />
            {fieldErrors.identifier && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.identifier}</p>
            )}
          </div>

          <div>
            <div className="relative">
              <input
                ref={passwordRef}
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                aria-label="Password"
                value={form.password}
                onChange={handlePasswordChange}
                onBlur={() => handleFieldBlur('password', form.password)}
                placeholder="Password"
                className="rp-input pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg grid place-items-center text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.password}</p>
            )}
          </div>

          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors"
            >
              Forgot password?
            </Link>
          </div>

          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-[var(--plum)] hover:opacity-95 text-[var(--plum-ink)] text-sm font-medium transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>

            <button
              type="button"
              onClick={() => switchMode('otp')}
              className="w-full h-11 rounded-full bg-[var(--paper)] hover:bg-[var(--paper-deep)] border border-[var(--border)] text-[var(--ink)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <EnvelopeSimple size={16} weight="regular" className="text-[var(--berry)]" />
              <span>Continue with Email OTP</span>
            </button>
          </div>
        </form>
      ) : otpStep === 'email' ? (
        <form onSubmit={handleSendOtp} className="space-y-3" noValidate>
          <div>
            <input
              ref={otpEmailRef}
              id="otp-email"
              type="email"
              autoComplete="email"
              aria-label="Email address"
              value={otpEmail}
              onChange={handleOtpEmailChange}
              onBlur={() => handleFieldBlur('otpEmail', otpEmail)}
              placeholder="Email"
              className="rp-input"
            />
            {fieldErrors.otpEmail && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.otpEmail}</p>
            )}
          </div>

          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-[var(--plum)] hover:opacity-95 text-[var(--plum-ink)] text-sm font-medium transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Sending OTP...' : 'Send 6-digit OTP'}
            </button>

            <button
              type="button"
              onClick={() => switchMode('password')}
              className="w-full h-11 rounded-full bg-[var(--paper)] hover:bg-[var(--paper-deep)] border border-[var(--border)] text-[var(--ink)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LockKey size={16} weight="regular" className="text-[var(--ink-2)]" />
              <span>Continue with Password</span>
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-3" noValidate>
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[var(--ink-2)] truncate">Code sent to {otpEmail}</span>
              <button
                type="button"
                onClick={() => {
                  setOtpStep('email');
                  setOtpCode('');
                  setError('');
                  setStatusMessage('');
                }}
                className="text-[var(--berry)] hover:underline cursor-pointer shrink-0 ml-2"
              >
                Change
              </button>
            </div>
            <input
              ref={otpInputRef}
              id="otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpCode}
              onChange={handleOtpCodeChange}
              onBlur={() => handleFieldBlur('otpCode', otpCode)}
              placeholder="6-digit OTP"
              className="rp-input text-center tracking-[0.35em] font-mono text-base"
            />
            {fieldErrors.otpCode && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.otpCode}</p>
            )}
          </div>

          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-full bg-[var(--plum)] hover:opacity-95 text-[var(--plum-ink)] text-sm font-medium transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify & Sign in'}
            </button>

            <button
              type="button"
              disabled={cooldown > 0 || resendLoading}
              onClick={handleResendOtp}
              className="w-full h-10 rounded-full text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] disabled:opacity-50 cursor-pointer"
            >
              {cooldown > 0
                ? `Resend OTP in ${cooldown}s`
                : resendLoading
                  ? 'Resending...'
                  : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}

      <p className="text-center text-xs text-[var(--ink-2)] pt-1">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="text-[var(--ink)] font-medium underline underline-offset-4 hover:text-[var(--berry)]">
          Sign up, it&apos;s free!
        </Link>
      </p>
    </AuthLayout>
  );
};

export default LoginPage;
