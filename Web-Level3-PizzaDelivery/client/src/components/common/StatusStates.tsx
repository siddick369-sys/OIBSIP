import { Link } from 'react-router-dom';
import { Icon, type IconName } from './Icon';

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading content" className="flex flex-col gap-gutter-lg">
      <div className="h-8 w-56 rounded bg-surface-variant animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-44 rounded-lg border border-border bg-surface p-gutter-md flex flex-col gap-gutter-sm"
          >
            <div className="h-5 w-2/3 rounded bg-surface-variant animate-pulse" />
            <div className="h-4 w-full rounded bg-surface-variant animate-pulse" />
            <div className="h-4 w-4/5 rounded bg-surface-variant animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PizzaGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading pizzas"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-surface border border-border rounded-lg overflow-hidden flex flex-col"
        >
          <div className="w-full aspect-[16/10] bg-surface-variant animate-pulse" />
          <div className="p-gutter-md flex flex-col gap-gutter-sm">
            <div className="h-5 w-2/3 rounded bg-surface-variant animate-pulse" />
            <div className="h-4 w-full rounded bg-surface-variant animate-pulse" />
            <div className="h-10 w-full rounded bg-surface-variant animate-pulse mt-gutter-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = 'search_off',
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="bg-surface border border-border rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
      <div className="w-12 h-12 rounded-full bg-surface-variant text-text-secondary inline-flex items-center justify-center">
        <Icon name={icon} size={24} />
      </div>
      <h3 className="font-headline text-headline-md text-on-surface">{title}</h3>
      <p className="font-body text-body-md text-text-secondary max-w-md">{description}</p>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="mt-gutter-xs inline-flex items-center justify-center px-gutter-md py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && !actionTo && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-gutter-xs inline-flex items-center justify-center px-gutter-md py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="bg-error-container text-on-error-container border border-error/20 rounded-lg p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
    >
      <div className="flex items-start gap-gutter-sm">
        <Icon name="error" size={20} className="mt-0.5" />
        <div>
          <h3 className="font-title text-title-md">{title}</h3>
          <p className="font-body text-body-md">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md shrink-0"
        >
          Try Again
        </button>
      )}
    </div>
  );
}
