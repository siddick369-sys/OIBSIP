import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../components/common/AuthLayout';
import { Icon } from '../components/common/Icon';
import type { ApiError } from '../services/apiClient';
import { authService } from '../services/authService';
import { evaluatePasswordStrength } from '../validators/authValidators';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token')?.trim() ?? '';

  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (token.trim().length < 16) {
      setError('A valid reset token is required.');
      return;
    }
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await authService.resetPassword(token.trim(), password);
      setCompleted(true);
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Reset link is invalid or has expired.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Reset password"
      subtitle="Choose a strong new password for your SLICECRAFT account."
    >
      {completed ? (
        <div className="flex flex-col gap-gutter-md">
          <div className="p-gutter-md rounded-md bg-success-container text-on-success-container flex items-start gap-gutter-sm">
            <Icon name="check_circle" size={20} className="mt-0.5" />
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-title text-title-md">Password updated</p>
              <p className="font-body text-body-md">
                Your password has been reset and existing sessions were revoked. Sign in with your
                new password.
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center justify-center min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
          >
            Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          {error && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-error-container text-on-error-container font-body text-body-md flex items-center gap-gutter-sm"
            >
              <Icon name="error" size={18} />
              <span>{error}</span>
            </div>
          )}

          {!initialToken && (
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Reset token</span>
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token from email"
                className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border font-mono text-mono-md focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="reset-password" className="font-label text-label-md text-on-surface">
              New password
            </label>
            <div className="relative flex items-center">
              <input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full min-h-[44px] pl-gutter-md pr-11 py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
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
            <span className="font-label text-label-sm text-text-secondary">
              Strength: {strength.label}
            </span>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Confirm new password</span>
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg"
          >
            {submitting ? 'Updating password...' : 'Reset Password'}
          </button>

          <Link
            to="/forgot-password"
            className="text-center font-label text-label-md text-text-secondary hover:text-primary-hover"
          >
            Request a new reset link
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}
