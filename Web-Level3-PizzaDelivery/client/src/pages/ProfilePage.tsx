import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { Icon } from '../components/common/Icon';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { ApiError } from '../services/apiClient';
import { authService } from '../services/authService';
import { loyaltyService } from '../services/loyaltyService';
import type { LoyaltyAccountSummary } from '../types/api';

export function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [resending, setResending] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  const [loyaltySummary, setLoyaltySummary] = useState<LoyaltyAccountSummary | null>(null);
  const [loyaltyLoading, setLoyaltyLoading] = useState(true);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setLoyaltyLoading(true);
    setLoyaltyError(null);
    loyaltyService
      .getSummary(controller.signal)
      .then((summary) => {
        if (!controller.signal.aborted) {
          setLoyaltySummary(summary);
        }
      })
      .catch((err) => {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        if (!controller.signal.aborted) {
          const apiErr = err as ApiError;
          setLoyaltyError(apiErr.message ?? 'Loyalty balance is temporarily unavailable.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoyaltyLoading(false);
        }
      });
    return () => controller.abort();
  }, [user]);

  if (!user) return null;

  const handleResendVerification = async () => {
    setResending(true);
    try {
      const res = await authService.resendVerification(user.email);
      showToast({
        title: 'Verification email sent',
        description: res.message,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({
        title: 'Could not resend verification',
        description: apiErr.message,
        variant: 'error',
      });
    } finally {
      setResending(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      setPwError('Current password is required.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwError(null);
    setPwSaving(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      showToast({
        title: 'Password updated',
        description: 'Please sign in again with your new password.',
        variant: 'success',
      });
      await refreshUser();
      navigate('/login');
    } catch (err) {
      const apiErr = err as ApiError;
      setPwError(apiErr.message ?? 'Unable to update password.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleLogoutAll = async () => {
    try {
      await authService.logoutAll();
      await logout();
      showToast({
        title: 'Signed out everywhere',
        description: 'All active sessions have been revoked.',
        variant: 'info',
      });
      navigate('/login');
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({
        title: 'Failed to revoke sessions',
        description: apiErr.message,
        variant: 'error',
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />
      <main id="main-content" className="flex-1 max-w-[960px] w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Your Account
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              View your verified account details and manage session security.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Link
              to="/loyalty"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md"
            >
              <Icon name="award" size={18} />
              <span>Rewards</span>
            </Link>
            <Link
              to="/orders"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md"
            >
              <Icon name="receipt_long" size={18} />
              <span>View Order History</span>
            </Link>
          </div>
        </div>

        {/* Account Details */}
        <section className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-on-surface">Profile Summary</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <span className="block font-label text-label-sm text-text-secondary">Full Name</span>
              <span className="font-title text-title-md text-on-surface">{user.fullName}</span>
            </div>
            <div>
              <span className="block font-label text-label-sm text-text-secondary">Email</span>
              <span className="font-title text-title-md text-on-surface">{user.email}</span>
            </div>
            <div>
              <span className="block font-label text-label-sm text-text-secondary">
                Verification Status
              </span>
              {user.isEmailVerified ? (
                <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                  <Icon name="check_circle" size={14} />
                  <span>Verified</span>
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-gutter-sm mt-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    <Icon name="warning" size={14} />
                    <span>Unverified</span>
                  </span>
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendVerification}
                    className="font-label text-label-sm text-primary-hover hover:underline disabled:opacity-60"
                  >
                    {resending ? 'Sending...' : 'Resend verification email'}
                  </button>
                </div>
              )}
            </div>
            <div>
              <span className="block font-label text-label-sm text-text-secondary">Role</span>
              <span className="font-label text-label-md text-on-surface capitalize">
                {user.role}
              </span>
            </div>
          </div>
        </section>

        {/* Loyalty Summary */}
        <section
          aria-labelledby="profile-loyalty-heading"
          className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-wrap items-center justify-between gap-gutter-md"
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary/10 text-primary">
              <Icon name="award" size={20} />
            </span>
            <div>
              <h2 id="profile-loyalty-heading" className="font-headline text-headline-md text-on-surface">
                SLICECRAFT Rewards
              </h2>
              {loyaltyLoading ? (
                <p className="font-body text-body-md text-text-secondary">
                  Loading loyalty balance...
                </p>
              ) : loyaltyError ? (
                <p role="alert" className="font-body text-body-md text-text-secondary">
                  {loyaltyError}
                </p>
              ) : loyaltySummary ? (
                <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                  <strong data-testid="profile-loyalty-balance" className="text-on-surface">
                    {loyaltySummary.balancePoints} pts
                  </strong>{' '}
                  available • {loyaltySummary.lifetimeEarnedPoints} pts lifetime earned
                </p>
              ) : null}
            </div>
          </div>
          <Link
            to="/loyalty"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md"
          >
            <Icon name="award" size={16} />
            <span>View Rewards</span>
          </Link>
        </section>

        {/* Change Password */}
        <form
          onSubmit={handleChangePassword}
          noValidate
          className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-headline-md text-on-surface">Change Password</h2>
          {pwError && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-error-container text-on-error-container font-body text-body-md flex items-center gap-gutter-sm"
            >
              <Icon name="error" size={18} />
              <span>{pwError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Current password</span>
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">New password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Confirm new password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-border">
            <button
              type="button"
              onClick={handleLogoutAll}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-error border border-error/30 hover:bg-error-container font-label text-label-md"
            >
              <Icon name="logout" size={16} />
              <span>Sign out of all devices</span>
            </button>
            <button
              type="submit"
              disabled={pwSaving}
              className="inline-flex items-center justify-center px-gutter-lg py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg"
            >
              {pwSaving ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </main>
      <Footer />
    </div>
  );
}
