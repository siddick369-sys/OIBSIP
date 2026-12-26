import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useToast } from '../../contexts/ToastContext';
import { Icon } from './Icon';

export function AppHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);
  const { totalCount } = useCart();
  const { user, isAuthenticated, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    showToast({ title: 'Signed out', description: 'Your session has been closed.', variant: 'info' });
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? 'font-label text-label-lg text-primary-hover'
      : 'font-label text-label-lg text-on-surface hover:text-primary-hover transition-colors duration-state-change';

  return (
    <header className="sticky top-0 z-30 bg-surface border-b border-border">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:px-gutter-md focus:py-2 focus:rounded focus:bg-primary focus:text-on-primary focus:font-label focus:text-label-md"
      >
        Skip to main content
      </a>
      <div className="max-w-[1280px] mx-auto px-gutter-md md:px-page-margin h-[72px] flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-lg">
          <Link
            to="/"
            className="flex items-center gap-gutter-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
          >
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary">
              <Icon name="local_pizza" size={20} />
            </span>
            <span className="font-headline text-title-lg text-on-surface tracking-tight">
              SLICECRAFT
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-lg">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/menu" className={navLinkClass}>
              Menu
            </NavLink>
            <NavLink to="/builder" className={navLinkClass}>
              Build Your Pizza
            </NavLink>
            {isAuthenticated && (
              <>
                <NavLink to="/orders" className={navLinkClass}>
                  Orders
                </NavLink>
                <NavLink to="/loyalty" className={navLinkClass}>
                  Rewards
                </NavLink>
                <NavLink to="/profile" className={navLinkClass}>
                  Profile
                </NavLink>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <Link
            to="/checkout"
            aria-label={`View shopping cart with ${totalCount} items`}
            className="relative inline-flex items-center justify-center w-11 h-11 rounded bg-surface text-on-surface border border-border hover:bg-surface-variant transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Icon name="shopping_bag" size={20} />
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-primary text-on-primary tabular-nums"
            >
              <span className="font-label text-label-sm">{totalCount}</span>
            </span>
          </Link>

          <div className="hidden sm:flex items-center gap-gutter-sm">
            {isAuthenticated && user ? (
              <>
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface-variant text-on-surface hover:bg-border/60 transition-colors duration-state-change font-label text-label-md"
                >
                  <Icon name="person" size={16} />
                  <span className="max-w-[140px] truncate">{user.fullName}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant transition-colors duration-state-change font-label text-label-md"
                >
                  <Icon name="logout" size={16} />
                  <span>Sign out</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center px-gutter-md py-2.5 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant transition-colors duration-state-change font-label text-label-lg"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center px-gutter-md py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change font-label text-label-lg"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded bg-surface text-on-surface border border-border hover:bg-surface-variant"
          >
            <Icon name={mobileOpen ? 'close' : 'menu'} size={22} />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden bg-surface border-t border-border px-gutter-md py-gutter-md flex flex-col gap-gutter-sm">
          <NavLink
            to="/"
            end
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `py-2 font-label text-label-lg ${isActive ? 'text-primary-hover' : 'text-on-surface'}`
            }
          >
            Home
          </NavLink>
          <NavLink
            to="/menu"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `py-2 font-label text-label-lg ${isActive ? 'text-primary-hover' : 'text-on-surface'}`
            }
          >
            Menu
          </NavLink>
          <NavLink
            to="/builder"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `py-2 font-label text-label-lg ${isActive ? 'text-primary-hover' : 'text-on-surface'}`
            }
          >
            Build Your Pizza
          </NavLink>
          {isAuthenticated && (
            <>
              <NavLink
                to="/orders"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `py-2 font-label text-label-lg ${isActive ? 'text-primary-hover' : 'text-on-surface'}`
                }
              >
                Orders
              </NavLink>
              <NavLink
                to="/loyalty"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `py-2 font-label text-label-lg ${isActive ? 'text-primary-hover' : 'text-on-surface'}`
                }
              >
                Rewards
              </NavLink>
              <NavLink
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `py-2 font-label text-label-lg ${isActive ? 'text-primary-hover' : 'text-on-surface'}`
                }
              >
                Profile
              </NavLink>
            </>
          )}
          <div className="pt-gutter-sm border-t border-border flex items-center gap-gutter-sm">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-gutter-xs rounded bg-surface text-on-surface border border-border font-label text-label-lg"
              >
                <Icon name="logout" size={16} />
                <span>Sign out</span>
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center rounded bg-surface text-on-surface border border-border font-label text-label-lg"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center rounded bg-primary text-on-primary font-label text-label-lg"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
