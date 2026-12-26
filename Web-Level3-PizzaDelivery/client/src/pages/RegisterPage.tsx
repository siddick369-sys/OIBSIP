import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/common/AuthLayout';
import { Icon } from '../components/common/Icon';
import { useAuth } from '../contexts/AuthContext';
import type { ApiError } from '../services/apiClient';
import { evaluatePasswordStrength, isValidEmail } from '../validators/authValidators';

interface RegisterErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  acceptTerms?: string;
}

export function RegisterPage() {
  const { register } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);

  const strength = evaluatePasswordStrength(password);

  const validateField = (field: keyof RegisterErrors, val?: string): string | undefined => {
    switch (field) {
      case 'fullName':
        return (val ?? fullName).trim().length < 2
          ? 'Please enter your full name.'
          : undefined;
      case 'email':
        return !isValidEmail(val ?? email)
          ? 'Please enter a valid email address.'
          : undefined;
      case 'password':
        return (val ?? password).length < 8
          ? 'Password must be at least 8 characters.'
          : undefined;
      case 'confirmPassword':
        return (val ?? confirmPassword) !== password
          ? 'Passwords do not match.'
          : undefined;
      case 'acceptTerms':
        return !acceptTerms ? 'You must accept the terms to continue.' : undefined;
    }
  };

  const validate = (): boolean => {
    const next: RegisterErrors = {};
    const fnErr = validateField('fullName');
    const emErr = validateField('email');
    const pwErr = validateField('password');
    const cpwErr = validateField('confirmPassword');
    const tmErr = validateField('acceptTerms');
    if (fnErr) next.fullName = fnErr;
    if (emErr) next.email = emErr;
    if (pwErr) next.password = pwErr;
    if (cpwErr) next.confirmPassword = cpwErr;
    if (tmErr) next.acceptTerms = tmErr;
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setApiError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      });
      setSubmittedEmail(email.trim());
      setServerMessage(res.message);
    } catch (err) {
      const errObj = err as ApiError;
      setApiError(errObj.message ?? 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const strengthColor =
    strength.score >= 4
      ? 'bg-success'
      : strength.score === 3
        ? 'bg-accent-orange'
        : strength.score >= 1
          ? 'bg-warning'
          : 'bg-border';

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join SLICECRAFT to order custom pizzas, track deliveries, and manage your account."
    >
      {submittedEmail ? (
        <div className="flex flex-col gap-gutter-md">
          <div className="p-gutter-md rounded-md bg-success-container text-on-success-container flex items-start gap-gutter-sm">
            <Icon name="check_circle" size={20} className="mt-0.5" />
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-title text-title-md">Account created</p>
              <p className="font-body text-body-md">
                {serverMessage ??
                  `We sent a verification link to ${submittedEmail}. Please verify your email before placing an order.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-gutter-sm">
            <Link
              to="/verify-email"
              className="inline-flex items-center justify-center px-gutter-md py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
            >
              Verify Email
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center px-gutter-md py-2.5 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-lg"
            >
              Go to Sign In
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          {apiError && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-error-container text-on-error-container font-body text-body-md flex items-center gap-gutter-sm"
            >
              <Icon name="error" size={18} />
              <span>{apiError}</span>
            </div>
          )}

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Full name</span>
            <input
              type="text"
              autoComplete="name"
              disabled={submitting}
              value={fullName}
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'register-fullname-error' : undefined}
              onChange={(e) => {
                const next = e.target.value;
                setFullName(next);
                if (errors.fullName) {
                  setErrors((prev) => ({ ...prev, fullName: validateField('fullName', next) }));
                }
              }}
              onBlur={() =>
                setErrors((prev) => ({ ...prev, fullName: validateField('fullName') }))
              }
              placeholder="Aarav Mehta"
              className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
            />
            {errors.fullName && (
              <span id="register-fullname-error" className="font-body text-body-md text-error">
                {errors.fullName}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Email address</span>
            <input
              type="email"
              autoComplete="email"
              disabled={submitting}
              value={email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'register-email-error' : undefined}
              onChange={(e) => {
                const next = e.target.value;
                setEmail(next);
                if (errors.email) {
                  setErrors((prev) => ({ ...prev, email: validateField('email', next) }));
                }
              }}
              onBlur={() => setErrors((prev) => ({ ...prev, email: validateField('email') }))}
              placeholder="aarav@example.in"
              className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
            />
            {errors.email && (
              <span id="register-email-error" className="font-body text-body-md text-error">
                {errors.email}
              </span>
            )}
          </label>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="register-password" className="font-label text-label-md text-on-surface">
              Password
            </label>
            <div className="relative flex items-center">
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                disabled={submitting}
                value={password}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'register-password-error' : undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  setPassword(next);
                  if (errors.password) {
                    setErrors((prev) => ({ ...prev, password: validateField('password', next) }));
                  }
                }}
                onBlur={() =>
                  setErrors((prev) => ({ ...prev, password: validateField('password') }))
                }
                placeholder="At least 8 characters"
                className="w-full min-h-[44px] pl-gutter-md pr-11 py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 inline-flex items-center justify-center w-9 h-9 rounded text-text-secondary hover:text-on-surface"
              >
                <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={18} />
              </button>
            </div>
            <div className="flex items-center gap-gutter-sm pt-1">
              <div className="flex-1 h-1.5 rounded-full bg-border overflow-hidden">
                <div
                  className={`h-full transition-all duration-state-change ${strengthColor}`}
                  style={{ width: `${(strength.score / 4) * 100}%` }}
                />
              </div>
              <span className="font-label text-label-sm text-text-secondary">{strength.label}</span>
            </div>
            {errors.password && (
              <span id="register-password-error" className="font-body text-body-md text-error">
                {errors.password}
              </span>
            )}
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Confirm password</span>
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              disabled={submitting}
              value={confirmPassword}
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? 'register-confirm-error' : undefined}
              onChange={(e) => {
                const next = e.target.value;
                setConfirmPassword(next);
                if (errors.confirmPassword) {
                  setErrors((prev) => ({
                    ...prev,
                    confirmPassword: validateField('confirmPassword', next),
                  }));
                }
              }}
              onBlur={() =>
                setErrors((prev) => ({
                  ...prev,
                  confirmPassword: validateField('confirmPassword'),
                }))
              }
              placeholder="Re-enter password"
              className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
            />
            {errors.confirmPassword && (
              <span id="register-confirm-error" className="font-body text-body-md text-error">
                {errors.confirmPassword}
              </span>
            )}
          </label>

          <label className="flex items-start gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="mt-1 rounded border-border text-primary focus:ring-primary"
            />
            <span className="font-body text-body-md text-on-surface-variant">
              I agree to the SLICECRAFT Terms of Service and Privacy Policy.
            </span>
          </label>
          {errors.acceptTerms && (
            <span className="font-body text-body-md text-error">{errors.acceptTerms}</span>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
          >
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>

          <p className="text-center font-body text-body-md text-text-secondary">
            Already have an account?{' '}
            <Link to="/login" className="font-label text-label-md text-primary-hover hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
