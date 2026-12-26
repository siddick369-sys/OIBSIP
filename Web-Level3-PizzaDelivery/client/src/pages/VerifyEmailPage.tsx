import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../components/common/AuthLayout';
import { Icon } from '../components/common/Icon';
import { useAuth } from '../contexts/AuthContext';
import type { ApiError } from '../services/apiClient';
import { authService } from '../services/authService';
import { isValidEmail } from '../validators/authValidators';

type VerificationState = 'idle' | 'verifying' | 'verified' | 'error';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token')?.trim() ?? '';
  const { isAuthenticated, refreshUser } = useAuth();

  const [state, setState] = useState<VerificationState>(tokenFromUrl ? 'verifying' : 'idle');
  const [tokenInput, setTokenInput] = useState(tokenFromUrl);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [resendEmail, setResendEmail] = useState('');
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const runVerification = async (token: string) => {
    setState('verifying');
    setErrorMessage(null);
    try {
      await authService.verifyEmail(token);
      setState('verified');
      if (isAuthenticated) {
        await refreshUser();
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setState('error');
      setErrorMessage(apiErr.message ?? 'Verification link is invalid or has expired.');
    }
  };

  useEffect(() => {
    if (tokenFromUrl) {
      void runVerification(tokenFromUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenFromUrl]);

  const handleManualVerify = (e: FormEvent) => {
    e.preventDefault();
    if (tokenInput.trim().length < 16) {
      setErrorMessage('Please enter a valid verification token.');
      setState('error');
      return;
    }
    void runVerification(tokenInput.trim());
  };

  const handleResend = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(resendEmail)) {
      setResendError('Enter a valid email address to request a new link.');
      setResendMessage(null);
      return;
    }
    setResendError(null);
    setResending(true);
    try {
      const res = await authService.resendVerification(resendEmail.trim());
      setResendMessage(res.message);
    } catch (err) {
      const apiErr = err as ApiError;
      setResendError(apiErr.message ?? 'Unable to resend verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Verify your email address to activate ordering and checkout."
    >
      {state === 'verifying' && (
        <div className="p-gutter-md rounded-md bg-secondary-container text-on-secondary-container flex items-center gap-gutter-sm">
          <Icon name="hourglass_top" size={20} />
          <span className="font-body text-body-md">Verifying your email token...</span>
        </div>
      )}

      {state === 'idle' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="p-gutter-md rounded-md bg-secondary-container text-on-secondary-container flex items-start gap-gutter-sm">
            <Icon name="mail" size={20} className="mt-0.5" />
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-title text-title-md">Check your inbox</p>
              <p className="font-body text-body-md">
                Click the verification link sent to your email address, or paste the verification
                token below.
              </p>
            </div>
          </div>

          <form onSubmit={handleManualVerify} className="flex flex-col gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Verification token</span>
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Paste token from email"
                className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border font-mono text-mono-md focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              className="min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
            >
              Verify Token
            </button>
          </form>
        </div>
      )}

      {state === 'verified' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="p-gutter-md rounded-md bg-success-container text-on-success-container flex items-start gap-gutter-sm">
            <Icon name="check_circle" size={20} className="mt-0.5" />
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-title text-title-md">Email verified</p>
              <p className="font-body text-body-md">
                Your email address is confirmed. You can now sign in and place orders.
              </p>
            </div>
          </div>
          <Link
            to={isAuthenticated ? '/menu' : '/login'}
            className="inline-flex items-center justify-center min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
          >
            {isAuthenticated ? 'Browse Menu' : 'Proceed to Sign In'}
          </Link>
        </div>
      )}

      {state === 'error' && (
        <div
          role="alert"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container flex items-start gap-gutter-sm"
        >
          <Icon name="warning" size={20} className="mt-0.5" />
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-title text-title-md">Verification failed</p>
            <p className="font-body text-body-md">
              {errorMessage ?? 'This verification token is invalid or has expired.'}
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleResend}
        noValidate
        className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-border"
      >
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">
            Request a new verification link
          </span>
          <input
            type="email"
            value={resendEmail}
            onChange={(e) => setResendEmail(e.target.value)}
            placeholder="aarav@example.in"
            className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
          />
        </label>
        {resendError && <span className="font-body text-body-md text-error">{resendError}</span>}
        {resendMessage && (
          <span className="font-body text-body-md text-success">{resendMessage}</span>
        )}
        <button
          type="submit"
          disabled={resending}
          className="min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-60 font-label text-label-md"
        >
          {resending ? 'Sending...' : 'Resend Verification Email'}
        </button>
      </form>
    </AuthLayout>
  );
}
