import { useCallback, useEffect, useState } from 'react';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { useToast } from '../contexts/ToastContext';
import type { ApiError } from '../services/apiClient';
import { reviewService } from '../services/reviewService';
import type { AdminReview, ReviewStatus } from '../types/api';

type StatusFilter = ReviewStatus | 'All';

function statusBadgeClass(status: ReviewStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-success-container text-on-success-container';
    case 'Rejected':
      return 'bg-error-container text-on-error-container';
    default:
      return 'bg-warning-container text-on-warning-container';
  }
}

export function AdminReviewsPage() {
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Pending');
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);

  const loadReviews = useCallback(
    async (
      filter: StatusFilter,
      targetPage: number,
      signal?: AbortSignal,
      isRefresh = false,
    ) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await reviewService.getAdminReviews(
          filter === 'All' ? undefined : filter,
          targetPage,
          20,
          signal,
        );
        if (signal?.aborted) return;
        setReviews(res.reviews);
        setPage(res.pagination.page);
        setTotalPages(res.pagination.totalPages);
      } catch (err) {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        const apiErr = err as ApiError;
        setError(apiErr.message ?? 'Unable to load reviews for moderation.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadReviews(statusFilter, page, controller.signal);
    return () => controller.abort();
  }, [loadReviews, statusFilter, page]);

  const handleModerate = async (reviewId: string, status: 'Approved' | 'Rejected') => {
    if (actingId) return;
    setActingId(reviewId);
    try {
      const moderationNote = (notes[reviewId] ?? '').trim();
      await reviewService.moderateAdminReview(reviewId, { status, moderationNote });
      showToast({
        title: `Review ${status.toLowerCase()}`,
        description: `The review has been marked as ${status}.`,
        variant: status === 'Approved' ? 'success' : 'info',
      });
      await loadReviews(statusFilter, page, undefined, true);
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({
        title: 'Moderation failed',
        description: apiErr.message ?? 'Could not update review status.',
        variant: 'error',
      });
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      <AdminSidebar />
      <main
        id="main-content"
        className="flex-1 min-w-0 max-w-[1200px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Review Moderation
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Approve or reject verified customer reviews before they appear publicly.
            </p>
          </div>
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadReviews(statusFilter, page, undefined, true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-60 font-label text-label-md"
          >
            <Icon name="history" size={18} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        <div role="tablist" aria-label="Filter reviews by moderation status" className="flex flex-wrap gap-gutter-xs">
          {(['Pending', 'Approved', 'Rejected', 'All'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab}
              onClick={() => {
                setStatusFilter(tab);
                setPage(1);
              }}
              className={`px-gutter-md py-2 min-h-[40px] rounded font-label text-label-md border transition-colors ${
                statusFilter === tab
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface text-on-surface border-border hover:bg-surface-variant'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {loading && reviews.length === 0 ? (
          <PageSkeleton />
        ) : error && reviews.length === 0 ? (
          <ErrorState
            title="Could not load reviews"
            message={error}
            onRetry={() => void loadReviews(statusFilter, page)}
          />
        ) : reviews.length === 0 ? (
          <EmptyState
            icon="star"
            title={`No ${statusFilter === 'All' ? '' : statusFilter.toLowerCase() + ' '}reviews`}
            description="Reviews matching this moderation filter will appear here."
          />
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="bg-surface border border-border rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <span className="font-title text-title-md text-on-surface">
                      {rev.pizzaName}
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${statusBadgeClass(
                        rev.status,
                      )}`}
                    >
                      {rev.status}
                    </span>
                    <span className="font-mono text-mono-sm text-text-secondary">
                      Order {rev.orderNumber}
                    </span>
                  </div>
                  <span className="font-title text-title-md text-primary tabular-nums">
                    {rev.rating} / 5 ★
                  </span>
                </div>

                <p className="font-body text-body-sm text-text-secondary">
                  By {rev.authorName} •{' '}
                  {new Date(rev.createdAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>

                {rev.comment && (
                  <p className="font-body text-body-md text-on-surface bg-background p-gutter-sm rounded border border-border">
                    {rev.comment}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-sm pt-gutter-xs">
                  <input
                    type="text"
                    maxLength={300}
                    placeholder="Optional moderation note..."
                    aria-label={`Moderation note for ${rev.pizzaName} review`}
                    value={notes[rev.id] ?? rev.moderationNote ?? ''}
                    onChange={(e) =>
                      setNotes((prev) => ({ ...prev, [rev.id]: e.target.value }))
                    }
                    className="flex-1 min-h-[40px] px-gutter-sm rounded bg-surface border border-border text-on-surface"
                  />
                  <div className="flex items-center gap-gutter-sm shrink-0">
                    <button
                      type="button"
                      disabled={actingId === rev.id}
                      onClick={() => void handleModerate(rev.id, 'Approved')}
                      className="px-gutter-md py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-label-md"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={actingId === rev.id}
                      onClick={() => void handleModerate(rev.id, 'Rejected')}
                      className="px-gutter-md py-2 min-h-[40px] rounded border border-error text-error hover:bg-error-container disabled:opacity-50 font-label text-label-md"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </article>
            ))}

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-gutter-md">
                <button
                  type="button"
                  disabled={page <= 1 || loading || refreshing}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-gutter-md py-2 min-h-[40px] rounded border border-border bg-surface hover:bg-surface-variant disabled:opacity-50 font-label text-label-md"
                >
                  Previous
                </button>
                <span className="font-label text-label-md text-text-secondary tabular-nums">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loading || refreshing}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-gutter-md py-2 min-h-[40px] rounded border border-border bg-surface hover:bg-surface-variant disabled:opacity-50 font-label text-label-md"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
