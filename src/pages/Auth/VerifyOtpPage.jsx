import { useState, useRef, useEffect } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle, WarningCircle } from '@phosphor-icons/react';
import useAuthStore from '@/store/authStore';
import { authAPI, userAPI } from '@/services/api';
import { detectAndSyncUserLocation, syncProfileLocationBaseline } from '@/utils/locationSync';
import { AuthLayout } from '@/components/AuthLayout';
import { GlassButton } from '@/components/ui/liquid-glass-shell';

const VerifyOtpPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const userId = searchParams.get('userId') ?? '';
  const login = useAuthStore((s) => s.login);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const inputRefs = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    const next = [...otp];
    next[index] = value.slice(-1);
    setOtp(next);
    setError('');
    if (value && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = [...pasted.padEnd(6, '').split('').slice(0, 6)];
    setOtp(next);
    inputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    const otpString = otp.join('');
    if (otpString.length < 6) {
      setError('Please enter all 6 digits.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const response = await authAPI.verifyOTP({ userId, otp: otpString });
      const data = response.data;

      let authUser = data?.user;
      let accessToken = data?.accessToken || data?.token;

      if ((!accessToken || !authUser) && location.state?.identifier && location.state?.password) {
        const loginRes = await authAPI.login(location.state.identifier, location.state.password);
        authUser = loginRes.data?.user;
        accessToken = loginRes.data?.accessToken || loginRes.data?.token;
      }

      if (accessToken && authUser) {
        login(authUser, accessToken);
        let activeProfile = authUser;

        try {
          const profileRes = await userAPI.getProfile();
          const fullProfile = profileRes.data?.data || profileRes.data?.user || profileRes.data;
          if (fullProfile) {
            updateUser(fullProfile);
            activeProfile = fullProfile;
          }
        } catch (profileErr) {
          console.warn('Could not prefetch profile after OTP verification:', profileErr);
        }

        syncProfileLocationBaseline(activeProfile);
        void detectAndSyncUserLocation();

        setSuccess(data.message || 'Email verified. Logging you in…');
        setTimeout(() => navigate('/feed', { replace: true }), 800);
      } else {
        setSuccess(data.message || 'Email verified. Redirecting to login…');
        setTimeout(() => navigate('/login', { replace: true }), 1800);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Verification failed. Please check the OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    const targetEmail = location.state?.email;
    if (!targetEmail) {
      setError('Email address unavailable. Please register or log in again to resend.');
      return;
    }
    setResendLoading(true);
    setError('');
    try {
      const res = await authAPI.resendOTP(targetEmail);
      setCooldown(60);
      setSuccess(res.data?.message || 'A new OTP has been sent to your email.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not resend OTP.');
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <AuthLayout mode="register" privacyMode={success ? 'celebrate' : 'idle'}>
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="rp-h2 text-[var(--ink)]">Verify your email</h1>
          <p className="text-sm text-[var(--ink-2)]">
            Enter the 6-digit verification code sent to{' '}
            <span className="font-medium text-[var(--ink)]">
              {location.state?.email || 'your email'}
            </span>
            .
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
          >
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--paper-deep)] border border-[var(--border)] text-xs text-[var(--ink)]"
          >
            <CheckCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-[var(--berry)]" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-5">
          <div className="grid grid-cols-6 gap-2" onPaste={handlePaste}>
            {otp.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => (inputRefs.current[idx] = el)}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleOtpChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                aria-label={`OTP digit ${idx + 1}`}
                className="rp-input text-center font-mono text-lg font-medium !px-0"
              />
            ))}
          </div>

          <GlassButton type="submit" variant="lime" size="lg" disabled={loading} className="w-full">
            {loading ? 'Verifying...' : 'Verify & Continue'}
          </GlassButton>
        </form>

        <div className="text-center">
          <button
            type="button"
            disabled={cooldown > 0 || resendLoading}
            onClick={handleResend}
            className="text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] disabled:opacity-50 cursor-pointer"
          >
            {cooldown > 0
              ? `Resend OTP in ${cooldown}s`
              : resendLoading
                ? 'Resending...'
                : 'Resend verification code'}
          </button>
        </div>
      </div>

      <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--ink-2)]">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Back to sign in</span>
        </Link>
        <Link to="/" className="hover:text-[var(--ink)] transition-colors">
          Home
        </Link>
      </div>
    </AuthLayout>
  );
};

export default VerifyOtpPage;
