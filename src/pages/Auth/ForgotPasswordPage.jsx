import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authAPI } from '@/services/api';
import {
  EnvelopeSimple,
  Key,
  LockKey,
  ArrowLeft,
  CheckCircle,
  WarningCircle,
  Eye,
  EyeSlash,
} from '@phosphor-icons/react';
import { AuthLayout } from '@/components/AuthLayout';
import { GlassButton } from '@/components/ui/liquid-glass-shell';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const urlToken = searchParams.get('token') || '';
  const urlUserId = searchParams.get('userId') || searchParams.get('uid') || '';
  const urlEmail = searchParams.get('email') || '';

  const [mode, setMode] = useState(urlToken ? 'reset' : 'request');

  const [email, setEmail] = useState(urlEmail);
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestSuccess, setRequestSuccess] = useState('');
  const [requestError, setRequestError] = useState('');

  const [resetData, setResetData] = useState({
    token: urlToken,
    userId: urlUserId,
    email: urlEmail,
    newPassword: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [pwFocused, setPwFocused] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState('');
  const [resetError, setResetError] = useState('');

  const privacyMode = resetSuccess
    ? 'celebrate'
    : pwFocused
      ? showPassword
        ? 'peeking'
        : 'hiding'
      : 'idle';

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    setRequestError('');
    setRequestSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setRequestError('Please enter your registered email address.');
      return;
    }

    setRequestLoading(true);
    try {
      const res = await authAPI.forgotPassword(cleanEmail);
      setRequestSuccess(
        res.data?.message ||
          'If your email is registered, you will receive a reset token / link shortly.'
      );
      setResetData((p) => ({ ...p, email: cleanEmail }));
    } catch (err) {
      setRequestError(
        err.response?.data?.message || 'Could not send reset link. Please try again.'
      );
    } finally {
      setRequestLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');

    const token = resetData.token.trim();
    const newPassword = resetData.newPassword;
    const confirmPassword = resetData.confirmPassword;

    if (!token) {
      setResetError('Reset token is required.');
      return;
    }
    if (newPassword.length < 8) {
      setResetError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match. Please verify.');
      return;
    }

    setResetLoading(true);
    try {
      const payload = {
        token,
        newPassword,
        userId: resetData.userId || undefined,
        email: resetData.email ? resetData.email.trim().toLowerCase() : undefined,
      };
      const res = await authAPI.resetPassword(payload);
      setResetSuccess(res.data?.message || 'Password updated successfully! Redirecting to login...');
      setTimeout(() => navigate('/login', { replace: true }), 1600);
    } catch (err) {
      setResetError(err.response?.data?.message || 'Could not reset password. Please check your token.');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <AuthLayout mode="forgot" privacyMode={privacyMode}>
      <div className="space-y-5">
        <div className="grid grid-cols-2 p-1 rounded-full bg-[var(--paper-deep)] border border-[var(--border)]">
          <button
            type="button"
            onClick={() => setMode('request')}
            className={`py-2 px-3 rounded-full text-xs font-medium transition-all cursor-pointer ${
              mode === 'request'
                ? 'bg-[var(--white)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            Request reset
          </button>
          <button
            type="button"
            onClick={() => setMode('reset')}
            className={`py-2 px-3 rounded-full text-xs font-medium transition-all cursor-pointer ${
              mode === 'reset'
                ? 'bg-[var(--white)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            Enter token
          </button>
        </div>

        <div className="space-y-1">
          <h1 className="rp-h2 text-[var(--ink)]">
            {mode === 'request' ? 'Reset password' : 'Set new password'}
          </h1>
          <p className="text-sm text-[var(--ink-2)]">
            {mode === 'request'
              ? 'Enter your registered email and we will send a password reset token.'
              : 'Paste your reset token and choose a new password.'}
          </p>
        </div>

        {mode === 'request' ? (
          <form onSubmit={handleRequestSubmit} className="space-y-4">
            {requestError && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-rose-600" />
                <span>{requestError}</span>
              </div>
            )}
            {requestSuccess && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--paper-deep)] border border-[var(--border)] text-xs text-[var(--ink)]">
                <CheckCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-[var(--berry)]" />
                <span>{requestSuccess}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="fp-email" className="block text-xs font-medium text-[var(--ink)]">
                Registered Email
              </label>
              <div className="relative">
                <EnvelopeSimple
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
                />
                <input
                  id="fp-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="rp-input rp-input-icon"
                />
              </div>
            </div>

            <GlassButton type="submit" variant="lime" size="lg" disabled={requestLoading} className="w-full">
              {requestLoading ? 'Sending...' : 'Send Reset Link'}
            </GlassButton>
          </form>
        ) : (
          <form onSubmit={handleResetSubmit} className="space-y-3.5">
            {resetError && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-rose-600" />
                <span>{resetError}</span>
              </div>
            )}
            {resetSuccess && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--paper-deep)] border border-[var(--border)] text-xs text-[var(--ink)]">
                <CheckCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-[var(--berry)]" />
                <span>{resetSuccess}</span>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="fp-token" className="block text-xs font-medium text-[var(--ink)]">
                Reset Token
              </label>
              <div className="relative">
                <Key
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
                />
                <input
                  id="fp-token"
                  type="text"
                  required
                  value={resetData.token}
                  onChange={(e) => setResetData((p) => ({ ...p, token: e.target.value }))}
                  placeholder="Paste reset token"
                  className="rp-input rp-input-icon font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="fp-newpw" className="block text-xs font-medium text-[var(--ink)]">
                New Password
              </label>
              <div className="relative">
                <LockKey
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
                />
                <input
                  id="fp-newpw"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={resetData.newPassword}
                  onChange={(e) => setResetData((p) => ({ ...p, newPassword: e.target.value }))}
                  onFocus={() => setPwFocused(true)}
                  onBlur={() => setPwFocused(false)}
                  placeholder="Min. 8 characters"
                  className="rp-input rp-input-icon pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg grid place-items-center text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {showPassword ? <EyeSlash size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="fp-confpw" className="block text-xs font-medium text-[var(--ink)]">
                Confirm New Password
              </label>
              <div className="relative">
                <LockKey
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
                />
                <input
                  id="fp-confpw"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={resetData.confirmPassword}
                  onChange={(e) => setResetData((p) => ({ ...p, confirmPassword: e.target.value }))}
                  onFocus={() => setPwFocused(true)}
                  onBlur={() => setPwFocused(false)}
                  placeholder="Repeat new password"
                  className="rp-input rp-input-icon"
                />
              </div>
            </div>

            <GlassButton type="submit" variant="lime" size="lg" disabled={resetLoading} className="w-full">
              {resetLoading ? 'Updating...' : 'Update Password'}
            </GlassButton>
          </form>
        )}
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
}
