import { Link } from 'react-router-dom';
import { AppHeader } from './AppHeader';
import { Footer } from './Footer';
import { Icon, type IconName } from './Icon';

export interface HttpErrorViewProps {
  statusCode: 403 | 404 | 500 | 503;
  title: string;
  description: string;
  icon?: IconName;
  primaryLabel?: string;
  primaryTo?: string;
  onPrimaryClick?: () => void;
  secondaryLabel?: string;
  secondaryTo?: string;
  withLayout?: boolean;
}

export function HttpErrorView({
  statusCode,
  title,
  description,
  icon = 'error',
  primaryLabel = 'Return to Storefront',
  primaryTo = '/',
  onPrimaryClick,
  secondaryLabel,
  secondaryTo,
  withLayout = true,
}: HttpErrorViewProps) {
  const badgeStyle =
    statusCode === 403
      ? 'bg-error-container text-on-error-container'
      : statusCode === 404
        ? 'bg-secondary-container text-on-secondary-container'
        : 'bg-warning-container text-on-warning-container';

  const card = (
    <div className="flex-1 flex items-center justify-center px-gutter-md py-gutter-xl">
      <div
        role={statusCode >= 500 || statusCode === 403 ? 'alert' : undefined}
        className="max-w-lg w-full bg-surface border border-border rounded-lg p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md"
      >
        <span className={`w-14 h-14 rounded-full inline-flex items-center justify-center ${badgeStyle}`}>
          <Icon name={icon} size={28} />
        </span>
        <span className="font-mono text-mono-md px-2.5 py-0.5 rounded-full bg-surface-variant text-on-surface-variant">
          HTTP {statusCode}
        </span>
        <h1 className="font-headline text-headline-md text-on-surface">{title}</h1>
        <p className="font-body text-body-md text-text-secondary">{description}</p>
        <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-xs">
          {onPrimaryClick ? (
            <button
              type="button"
              onClick={onPrimaryClick}
              className="px-gutter-md py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg inline-flex items-center justify-center"
            >
              {primaryLabel}
            </button>
          ) : (
            <Link
              to={primaryTo}
              className="px-gutter-md py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg inline-flex items-center justify-center"
            >
              {primaryLabel}
            </Link>
          )}
          {secondaryLabel && secondaryTo && (
            <Link
              to={secondaryTo}
              className="px-gutter-md py-2.5 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-lg inline-flex items-center justify-center"
            >
              {secondaryLabel}
            </Link>
          )}
        </div>
      </div>
    </div>
  );

  if (!withLayout) {
    return <div className="min-h-screen bg-background flex flex-col">{card}</div>;
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <AppHeader />
      <main id="main-content" className="flex-1 flex flex-col">
        {card}
      </main>
      <Footer />
    </div>
  );
}

export function NotFoundPage() {
  return (
    <HttpErrorView
      statusCode={404}
      icon="search_off"
      title="Page Not Found"
      description="The page you are looking for does not exist or may have been moved."
      primaryLabel="Return to Storefront"
      primaryTo="/"
      secondaryLabel="Browse Menu"
      secondaryTo="/menu"
    />
  );
}

export function ForbiddenPage() {
  return (
    <HttpErrorView
      statusCode={403}
      icon="lock"
      title="Access Denied"
      description="You do not have permission to view this page."
      primaryLabel="Return to Storefront"
      primaryTo="/"
      secondaryLabel="Sign In"
      secondaryTo="/login"
    />
  );
}

export function ServerErrorPage({ onRetry }: { onRetry?: () => void }) {
  return (
    <HttpErrorView
      statusCode={500}
      icon="warning"
      title="Something Went Wrong"
      description="An unexpected error occurred. Please try again or return to the storefront."
      primaryLabel={onRetry ? 'Try Again' : 'Return to Storefront'}
      primaryTo="/"
      onPrimaryClick={onRetry}
      secondaryLabel={onRetry ? 'Return to Storefront' : undefined}
      secondaryTo={onRetry ? '/' : undefined}
      withLayout={false}
    />
  );
}
