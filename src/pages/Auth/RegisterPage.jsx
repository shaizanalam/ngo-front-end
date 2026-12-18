import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Phone,
  EnvelopeSimple,
  LockKey,
  Eye,
  EyeSlash,
  ArrowLeft,
  WarningCircle,
} from '@phosphor-icons/react';
import { authAPI } from '@/services/api';
import { AuthLayout, AuthModeTabs } from '@/components/AuthLayout';
import { GlassButton } from '@/components/ui/liquid-glass-shell';

const RegisterPage = () => {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [pwFocused, setPwFocused] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const privacyMode = pwFocused ? (showPassword ? 'peeking' : 'hiding') : 'idle';

  const handleChange = (e) => {
    const { name, value } = e.target;
    const nextVal = name === 'phone' ? value.replace(/\D/g, '').slice(0, 10) : value;
    setForm((prev) => ({ ...prev, [name]: nextVal }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const validate = () => {
    const errors = {};

    if (form.name.trim().length < 3)
      errors.name = 'Name must be at least 3 characters.';

    if (!/^[0-9]{10}$/.test(form.phone))
      errors.phone = 'Phone must be exactly 10 digits.';

    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      errors.email = 'Enter a valid email address.';

    if (form.password.length < 8)
      errors.password = 'Password must be at least 8 characters.';

    if (form.password !== form.confirmPassword)
      errors.confirmPassword = 'Passwords do not match.';

    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setLoading(true);

    try {
      const response = await authAPI.register({
        name: form.name,
        phone: form.phone,
        password: form.password,
        email: form.email,
      });

      const data = response.data;

      if (data.userId && form.email) {
        navigate(`/verify-otp?userId=${data.userId}`, {
          replace: true,
          state: {
            identifier: form.email || form.phone,
            password: form.password,
            email: form.email,
          },
        });
      } else {
        navigate('/login', { replace: true });
      }
    } catch (err) {
      const res = err.response;
      const data = res?.data || {};

      if (data.errors) {
        const formatted = {};
        Object.entries(data.errors).forEach(([key, val]) => {
          if (val?._errors?.length) formatted[key] = val._errors[0];
        });
        setFieldErrors(formatted);
      } else {
        setServerError(data.message || err.message || 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout mode="register" privacyMode={privacyMode}>
      <div className="space-y-5">
        <AuthModeTabs active="register" />

        <div className="space-y-1">
          <h1 className="rp-h2 text-[var(--ink)]">Create account</h1>
          <p className="text-sm text-[var(--ink-2)]">
            Join RescuePulse to report SOS alerts, follow cases, and fund vet bills.
          </p>
        </div>

        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
          >
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5 text-rose-600" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <div className="space-y-1">
            <label htmlFor="reg-name" className="block text-xs font-medium text-[var(--ink)]">
              Full Name
            </label>
            <div className="relative">
              <User
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
              />
              <input
                id="reg-name"
                name="name"
                type="text"
                required
                value={form.name}
                onChange={handleChange}
                placeholder="Your full name"
                className="rp-input rp-input-icon"
              />
            </div>
            {fieldErrors.name && <p className="text-xs text-rose-600">{fieldErrors.name}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="reg-phone" className="block text-xs font-medium text-[var(--ink)]">
                10-Digit Phone
              </label>
              <div className="relative">
                <Phone
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
                />
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="9876543210"
                  className="rp-input rp-input-icon tabular-nums"
                />
              </div>
              {fieldErrors.phone && <p className="text-xs text-rose-600">{fieldErrors.phone}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="reg-email" className="block text-xs font-medium text-[var(--ink)]">
                Email (optional)
              </label>
              <div className="relative">
                <EnvelopeSimple
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
                />
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  className="rp-input rp-input-icon"
                />
              </div>
              {fieldErrors.email && <p className="text-xs text-rose-600">{fieldErrors.email}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="reg-password" className="block text-xs font-medium text-[var(--ink)]">
                Password
              </label>
              <div className="relative">
                <LockKey
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
                />
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={handleChange}
                  onFocus={() => setPwFocused(true)}
                  onBlur={() => setPwFocused(false)}
                  placeholder="Min. 8 chars"
                  className="rp-input rp-input-icon pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg grid place-items-center text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {showPassword ? <EyeSlash size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-rose-600">{fieldErrors.password}</p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="reg-confirm" className="block text-xs font-medium text-[var(--ink)]">
                Confirm Password
              </label>
              <div className="relative">
                <LockKey
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] pointer-events-none"
                />
                <input
                  id="reg-confirm"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.confirmPassword}
                  onChange={handleChange}
                  onFocus={() => setPwFocused(true)}
                  onBlur={() => setPwFocused(false)}
                  placeholder="Repeat password"
                  className="rp-input rp-input-icon"
                />
              </div>
              {fieldErrors.confirmPassword && (
                <p className="text-xs text-rose-600">{fieldErrors.confirmPassword}</p>
              )}
            </div>
          </div>

          <GlassButton
            type="submit"
            variant="lime"
            size="lg"
            disabled={loading}
            className="w-full mt-1"
          >
            {loading ? 'Creating account...' : 'Create Account'}
          </GlassButton>
        </form>
      </div>

      <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--ink-2)]">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Back to home</span>
        </Link>
        <span>
          Already registered?{' '}
          <Link to="/login" className="font-medium text-[var(--ink)] hover:underline">
            Sign in
          </Link>
        </span>
      </div>
    </AuthLayout>
  );
};

export default RegisterPage;
