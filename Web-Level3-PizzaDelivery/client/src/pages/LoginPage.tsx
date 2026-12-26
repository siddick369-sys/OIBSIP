import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/common/AuthLayout';
import { Icon } from '../components/common/Icon';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { ApiError } from '../services/apiClient';
import { isValidEmail } from '../validators/authValidators';

export function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(fromPath, { replace: true });
    }
  }, [isAuthenticated, navigate, fromPath]);

  const validateField = (field: 'email' | 'password', value: string): string | undefined => {
    if (field === 'email' && !isValidEmail(value)) {
      return 'Please enter a valid email address.';
    }
    if (field === 'password' && !value) {
      return 'Please enter your password.';
    }
    return undefined;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const emailErr = validateField('email', email);
    const passwordErr = validateField('password', password);
    if (emailErr || passwordErr) {
      setFieldErrors({ email: emailErr, password: passwordErr });
      setError(emailErr ?? passwordErr ?? 'Please check your credentials.');
      return;
    }

    setFieldErrors({});
    setError(null);
    setLoading(true);
    try {
      const user = await login({ email: email.trim(), password });
      showToast({
        title: `Welcome back, ${user.fullName}`,
        variant: 'success',
        durationMs: 3000,
      });
      navigate(fromPath, { replace: true });
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to view your order history, verify checkout, and track your pizza."
    >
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

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">Email address</span>
          <input
            type="email"
            autoComplete="email"
            disabled={loading}
            value={email}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            onChange={(e) => {
              const next = e.target.value;
              setEmail(next);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: validateField('email', next) }));
              }
            }}
            onBlur={() =>
              setFieldErrors((prev) => ({ ...prev, email: validateField('email', email) }))
            }
            placeholder="aarav@example.in"
            className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
          />
          {fieldErrors.email && (
            <span id="login-email-error" className="font-body text-body-md text-error">
              {fieldErrors.email}
            </span>
          )}
        </label>

        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm">
            <label htmlFor="login-password" className="font-label text-label-md text-on-surface">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="font-label text-label-sm text-primary-hover hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative flex items-center">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              disabled={loading}
              value={password}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
              onChange={(e) => {
                const next = e.target.value;
                setPassword(next);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    password: validateField('password', next),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  password: validateField('password', password),
                }))
              }
              placeholder="Enter your password"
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
          {fieldErrors.password && (
            <span id="login-password-error" className="font-body text-body-md text-error">
              {fieldErrors.password}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg transition-colors duration-state-change"
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>

        <p className="text-center font-body text-body-md text-text-secondary">
          New to SLICECRAFT?{' '}
          <Link to="/register" className="font-label text-label-md text-primary-hover hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
