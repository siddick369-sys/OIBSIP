import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { Icon } from '../common/Icon';

export function AdminSidebar() {
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navOpen]);
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await logout();
    setNavOpen(false);
    showToast({ title: 'Signed out', description: 'Admin session closed.', variant: 'info' });
    navigate('/admin/login');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? 'flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary-container text-on-primary-container font-label text-label-lg'
      : 'flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded text-on-surface hover:bg-surface-variant font-label text-label-lg';

  return (
    <aside className="w-full lg:w-[260px] shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-border flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:px-gutter-md focus:py-2 focus:rounded focus:bg-primary focus:text-on-primary focus:font-label focus:text-label-md"
      >
        Skip to main content
      </a>
      <div className="h-[72px] px-gutter-lg flex items-center justify-between border-b border-border">
        <Link to="/admin" className="flex items-center gap-gutter-sm">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-primary text-on-primary">
            <Icon name="admin_panel_settings" size={18} />
          </span>
          <span className="font-headline text-title-md text-on-surface">SLICECRAFT Admin</span>
        </Link>
        <button
          type="button"
          aria-label="Toggle admin navigation"
          aria-expanded={navOpen}
          onClick={() => setNavOpen((prev) => !prev)}
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-border"
        >
          <Icon name={navOpen ? 'close' : 'menu'} size={20} />
        </button>
      </div>

      <nav
        aria-label="Admin navigation"
        className={`${navOpen ? 'flex' : 'hidden'} lg:flex flex-col gap-gutter-xs p-gutter-md flex-1`}
      >
        <NavLink to="/admin" end onClick={() => setNavOpen(false)} className={linkClass}>
          <Icon name="dashboard" size={20} />
          <span>Dashboard</span>
        </NavLink>
        <NavLink to="/admin/orders" onClick={() => setNavOpen(false)} className={linkClass}>
          <Icon name="receipt_long" size={20} />
          <span>Order Management</span>
        </NavLink>
        <NavLink to="/admin/catalog" onClick={() => setNavOpen(false)} className={linkClass}>
          <Icon name="local_pizza" size={20} />
          <span>Menu Catalog</span>
        </NavLink>
        <NavLink to="/admin/inventory" onClick={() => setNavOpen(false)} className={linkClass}>
          <Icon name="inventory_2" size={20} />
          <span>Inventory &amp; Alerts</span>
        </NavLink>
        <NavLink to="/admin/reviews" onClick={() => setNavOpen(false)} className={linkClass}>
          <Icon name="star" size={20} />
          <span>Review Moderation</span>
        </NavLink>
        <NavLink to="/admin/settings" onClick={() => setNavOpen(false)} className={linkClass}>
          <Icon name="notifications" size={20} />
          <span>Operational Alerts</span>
        </NavLink>

        <div className="mt-auto pt-gutter-md border-t border-border flex flex-col gap-gutter-xs">
          {user && (
            <div className="px-gutter-md py-2 text-body-md">
              <p className="font-label text-label-md text-on-surface truncate">{user.fullName}</p>
              <p className="font-body text-label-sm text-text-secondary truncate">{user.email}</p>
            </div>
          )}
          <Link
            to="/"
            onClick={() => setNavOpen(false)}
            className="flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded text-text-secondary hover:bg-surface-variant font-label text-label-md"
          >
            <Icon name="storefront" size={18} />
            <span>View Storefront</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded text-error hover:bg-error-container/50 font-label text-label-md text-left"
          >
            <Icon name="logout" size={18} />
            <span>Sign out</span>
          </button>
        </div>
      </nav>
    </aside>
  );
}
