import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/common/AuthLayout';
import { Icon } from '../components/common/Icon';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { ApiError } from '../services/apiClient';
import { isValidEmail } from '../validators/authValidators';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, login, logout } = useAuth();
  const { showToast } = useToast();

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/admin';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') {
      navigate(fromPath.startsWith('/admin') ? fromPath : '/admin', { replace: true });
    }
  }, [isAuthenticated, user, navigate, fromPath]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError('Enter a valid administrator email.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const loggedIn = await login({ email: email.trim(), password });
      if (loggedIn.role !== 'admin') {
        await logout();
        setError('Access denied: this portal is restricted to administrator accounts.');
        return;
      }
      showToast({
        title: 'Admin session active',
        description: `Signed in as ${loggedIn.fullName}.`,
        variant: 'success',
        durationMs: 3000,
      });
      navigate('/admin', { replace: true });
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Administrator sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Admin Portal Sign In"
      subtitle="Restricted operations access for SLICECRAFT kitchen, catalog, and inventory management."
    >
      <div className="p-gutter-sm rounded bg-secondary-container text-on-secondary-container flex items-center gap-gutter-sm font-label text-label-sm">
        <Icon name="admin_panel_settings" size={18} />
        <span>Backend RBAC verifies administrator role and permissions on every request.</span>
      </div>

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
          <span className="font-label text-label-md text-on-surface">Admin email</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@slicecraft.in"
            className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
          />
        </label>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="admin-password" className="font-label text-label-md text-on-surface">
            Password
          </label>
          <div className="relative flex items-center">
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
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
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg"
        >
          {loading ? 'Verifying...' : 'Sign In to Admin Portal'}
        </button>

        <Link
          to="/"
          className="text-center font-label text-label-md text-text-secondary hover:text-primary-hover"
        >
          Return to Customer Storefront
        </Link>
      </form>
    </AuthLayout>
  );
}
