import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/common/AuthLayout';
import { Icon } from '../components/common/Icon';
import type { ApiError } from '../services/apiClient';
import { authService } from '../services/authService';
import { isValidEmail } from '../validators/authValidators';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverMessage, setServerMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await authService.forgotPassword(email.trim());
      setServerMessage(res.message);
      setSubmitted(true);
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Unable to process request right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email address and we will send password reset instructions if an account exists."
    >
      {submitted ? (
        <div className="flex flex-col gap-gutter-md">
          <div className="p-gutter-md rounded-md bg-success-container text-on-success-container flex items-start gap-gutter-sm">
            <Icon name="check_circle" size={20} className="mt-0.5" />
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-title text-title-md">Request received</p>
              <p className="font-body text-body-md">
                {serverMessage ??
                  'If an account is registered with that email address, a password reset link will be sent shortly.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-gutter-sm">
            <Link
              to="/reset-password"
              className="inline-flex items-center justify-center px-gutter-md py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
            >
              Enter Reset Token
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center px-gutter-md py-2.5 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-lg"
            >
              Back to Sign In
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Email address</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aarav@example.in"
              className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            />
            {error && <span className="font-body text-body-md text-error">{error}</span>}
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg"
          >
            {submitting ? 'Sending...' : 'Send Reset Link'}
          </button>

          <Link
            to="/login"
            className="text-center font-label text-label-md text-text-secondary hover:text-primary-hover"
          >
            Return to Sign In
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}
