import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import type { ApiError } from '../../services/apiClient';
import { reviewService } from '../../services/reviewService';
import type {
  EligibleOrderForReview,
  MyReview,
  PizzaRatingSummary,
  PublicReview,
  ReviewStatus,
} from '../../types/api';
import { Icon } from '../common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../common/StatusStates';

interface PizzaReviewsSectionProps {
  pizzaId: string;
  pizzaName: string;
}

const REVIEWS_PER_PAGE = 5;

function statusBadge(status: ReviewStatus): { label: string; className: string } {
  switch (status) {
    case 'Approved':
      return { label: 'Approved', className: 'bg-success-container text-on-success-container' };
    case 'Rejected':
      return { label: 'Rejected', className: 'bg-error-container text-on-error-container' };
    default:
      return {
        label: 'Pending Moderation',
        className: 'bg-warning-container text-on-warning-container',
      };
  }
}

function StarDisplay({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5 text-primary"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Icon
          key={star}
          name="star"
          size={15}
          className={star <= Math.round(rating) ? 'fill-current text-primary' : 'text-border'}
        />
      ))}
    </span>
  );
}

export function PizzaReviewsSection({ pizzaId, pizzaName }: PizzaReviewsSectionProps) {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const [summary, setSummary] = useState<PizzaRatingSummary | null>(null);
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [eligibleOrders, setEligibleOrders] = useState<EligibleOrderForReview[]>([]);
  const [myReviews, setMyReviews] = useState<MyReview[]>([]);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);

  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const loadPublicReviews = useCallback(
    async (targetPage: number, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await reviewService.getPublicPizzaReviews(
          pizzaId,
          targetPage,
          REVIEWS_PER_PAGE,
          signal,
        );
        if (signal?.aborted) return;
        setSummary(res.summary);
        setReviews(res.reviews);
        setPage(res.pagination.page);
        setTotalPages(res.pagination.totalPages);
      } catch (err) {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        const apiErr = err as ApiError;
        setError(apiErr.message ?? 'Unable to load customer reviews.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [pizzaId],
  );

  const loadEligibility = useCallback(
    async (signal?: AbortSignal) => {
      if (!isAuthenticated) {
        setEligibleOrders([]);
        setMyReviews([]);
        return;
      }
      setEligibilityLoading(true);
      try {
        const res = await reviewService.getEligibility(pizzaId, signal);
        if (signal?.aborted) return;
        setEligibleOrders(res.eligibleOrders);
        setMyReviews(res.existingReviews);
        if (res.eligibleOrders.length > 0) {
          setSelectedOrderId((prev) =>
            res.eligibleOrders.some((o) => o.orderId === prev)
              ? prev
              : res.eligibleOrders[0].orderId,
          );
        } else {
          setSelectedOrderId('');
        }
      } catch {
        // Non-blocking: public reviews remain visible
      } finally {
        if (!signal?.aborted) setEligibilityLoading(false);
      }
    },
    [isAuthenticated, pizzaId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPublicReviews(page, controller.signal);
    return () => controller.abort();
  }, [loadPublicReviews, page]);

  useEffect(() => {
    const controller = new AbortController();
    void loadEligibility(controller.signal);
    return () => controller.abort();
  }, [loadEligibility]);

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;

    if (!selectedOrderId) {
      setFormError('Please select a delivered order to review.');
      return;
    }
    if (rating < 1 || rating > 5) {
      setFormError('Please select a rating between 1 and 5 stars.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setFormError(null);
    try {
      await reviewService.createReview({
        pizzaId,
        orderId: selectedOrderId,
        rating,
        comment: comment.trim(),
      });
      setComment('');
      setRating(5);
      showToast({
        title: 'Review submitted',
        description: 'Your review is pending moderation and will appear once approved.',
        variant: 'success',
      });
      await loadEligibility();
    } catch (err) {
      const apiErr = err as ApiError;
      setFormError(apiErr.message ?? 'Could not submit your review.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const startEdit = (review: MyReview) => {
    setEditingReviewId(review.id);
    setEditRating(review.rating);
    setEditComment(review.comment);
    setEditError(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReviewId || editSaving) return;

    setEditSaving(true);
    setEditError(null);
    try {
      await reviewService.updateOwnReview(editingReviewId, {
        rating: editRating,
        comment: editComment.trim(),
      });
      setEditingReviewId(null);
      showToast({
        title: 'Review updated',
        description: 'Your edited review has been submitted for re-moderation.',
        variant: 'success',
      });
      await Promise.all([loadEligibility(), loadPublicReviews(page)]);
    } catch (err) {
      const apiErr = err as ApiError;
      setEditError(apiErr.message ?? 'Could not update your review.');
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="pizza-reviews-heading"
      className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-lg"
    >
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h2 id="pizza-reviews-heading" className="font-headline text-headline-md text-on-surface">
            Customer Reviews &amp; Ratings
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Verified reviews from delivered {pizzaName} orders.
          </p>
        </div>

        {summary && (
          <div className="flex items-center gap-gutter-sm px-gutter-md py-2 rounded-md bg-surface-variant">
            <span
              data-testid="pizza-average-rating"
              className="font-headline text-headline-md text-on-surface tabular-nums"
            >
              {summary.reviewCount > 0 ? summary.averageRating.toFixed(1) : '—'}
            </span>
            <div className="flex flex-col">
              <StarDisplay rating={summary.averageRating} />
              <span className="font-label text-label-sm text-text-secondary tabular-nums">
                {summary.reviewCount} {summary.reviewCount === 1 ? 'review' : 'reviews'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Rating Breakdown */}
      {summary && summary.reviewCount > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-gutter-sm pt-gutter-sm border-t border-border">
          {(['5', '4', '3', '2', '1'] as const).map((star) => {
            const count = summary.ratingBreakdown[star] ?? 0;
            const pct = summary.reviewCount > 0 ? Math.round((count / summary.reviewCount) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-2 text-body-sm">
                <span className="font-label text-label-sm text-on-surface w-8 tabular-nums">
                  {star}★
                </span>
                <div className="flex-1 h-2 rounded-full bg-surface-variant overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono text-mono-sm text-text-secondary tabular-nums w-6 text-right">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Eligibility & Write / Edit Review */}
      <div className="border-t border-border pt-gutter-md flex flex-col gap-gutter-md">
        {!isAuthenticated ? (
          <div className="p-gutter-md rounded-md bg-surface-variant/60 border border-border flex flex-wrap items-center justify-between gap-gutter-sm">
            <p className="font-body text-body-md text-on-surface-variant">
              Sign in after your order is delivered to leave a verified review for {pizzaName}.
            </p>
            <Link
              to="/login"
              className="inline-flex items-center px-gutter-md py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              Sign in to Review
            </Link>
          </div>
        ) : eligibilityLoading ? (
          <p className="font-body text-body-md text-text-secondary">
            Checking your order eligibility...
          </p>
        ) : (
          <>
            {myReviews.length > 0 && (
              <div className="flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-md text-on-surface">Your Reviews</h3>
                {myReviews.map((rev) => {
                  const badge = statusBadge(rev.status);
                  const isEditing = editingReviewId === rev.id;
                  return (
                    <div
                      key={rev.id}
                      className="p-gutter-md rounded-md border border-border bg-background flex flex-col gap-gutter-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <StarDisplay rating={rev.rating} />
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="font-mono text-mono-sm text-text-secondary">
                            Order {rev.orderNumber}
                          </span>
                        </div>
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startEdit(rev)}
                            className="inline-flex items-center gap-1 px-gutter-sm py-1.5 min-h-[36px] rounded border border-border bg-surface hover:bg-surface-variant font-label text-label-sm"
                          >
                            <Icon name="edit" size={14} />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>

                      {isEditing ? (
                        <form onSubmit={handleSaveEdit} className="flex flex-col gap-gutter-sm">
                          {editError && (
                            <div
                              role="alert"
                              className="p-gutter-sm rounded bg-error-container text-on-error-container font-body text-body-sm"
                            >
                              {editError}
                            </div>
                          )}
                          <div className="flex items-center gap-1" role="group" aria-label="Edit rating">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                aria-label={`Rate ${star} star${star === 1 ? '' : 's'}`}
                                aria-pressed={editRating === star}
                                onClick={() => setEditRating(star)}
                                className="p-1.5 rounded hover:bg-surface-variant focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                              >
                                <Icon
                                  name="star"
                                  size={20}
                                  className={
                                    star <= editRating
                                      ? 'fill-current text-primary'
                                      : 'text-border'
                                  }
                                />
                              </button>
                            ))}
                          </div>
                          <textarea
                            rows={3}
                            maxLength={1000}
                            value={editComment}
                            onChange={(e) => setEditComment(e.target.value)}
                            aria-label="Edit review comment"
                            className="w-full px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:outline-none"
                          />
                          <p className="font-body text-body-sm text-text-secondary">
                            Saving changes returns your review to pending moderation.
                          </p>
                          <div className="flex items-center gap-gutter-sm">
                            <button
                              type="submit"
                              disabled={editSaving}
                              className="px-gutter-md py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
                            >
                              {editSaving ? 'Saving...' : 'Save Changes'}
                            </button>
                            <button
                              type="button"
                              disabled={editSaving}
                              onClick={() => setEditingReviewId(null)}
                              className="px-gutter-md py-2 min-h-[40px] rounded border border-border bg-surface hover:bg-surface-variant font-label text-label-md"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          {rev.comment && (
                            <p className="font-body text-body-md text-on-surface">{rev.comment}</p>
                          )}
                          {rev.moderationNote && (
                            <p className="font-body text-body-sm text-text-secondary">
                              Moderator note: {rev.moderationNote}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {eligibleOrders.length > 0 ? (
              <form
                onSubmit={handleSubmitReview}
                className="p-gutter-md rounded-md border border-border bg-background flex flex-col gap-gutter-sm"
              >
                <h3 className="font-title text-title-md text-on-surface">Write a Review</h3>
                {!user?.isEmailVerified && (
                  <p className="font-body text-body-sm text-warning">
                    Please verify your email address before submitting a review.
                  </p>
                )}
                {formError && (
                  <div
                    role="alert"
                    className="p-gutter-sm rounded bg-error-container text-on-error-container font-body text-body-sm"
                  >
                    {formError}
                  </div>
                )}

                {eligibleOrders.length > 1 && (
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">
                      Delivered Order
                    </span>
                    <select
                      value={selectedOrderId}
                      onChange={(e) => setSelectedOrderId(e.target.value)}
                      className="min-h-[40px] px-gutter-sm rounded bg-surface border border-border text-on-surface"
                    >
                      {eligibleOrders.map((ord) => (
                        <option key={ord.orderId} value={ord.orderId}>
                          {ord.orderNumber}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface">Rating</span>
                  <div className="flex items-center gap-1" role="group" aria-label="Select star rating">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`Rate ${star} star${star === 1 ? '' : 's'}`}
                        aria-pressed={rating === star}
                        onClick={() => setRating(star)}
                        className="p-1.5 rounded hover:bg-surface-variant focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <Icon
                          name="star"
                          size={22}
                          className={
                            star <= rating ? 'fill-current text-primary' : 'text-border'
                          }
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface">
                    Comment (optional)
                  </span>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={`Share what you liked about ${pizzaName}...`}
                    className="w-full px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:outline-none"
                  />
                </label>

                <div>
                  <button
                    type="submit"
                    disabled={submitting || !user?.isEmailVerified}
                    className="inline-flex items-center justify-center px-gutter-lg py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg"
                  >
                    {submitting ? 'Submitting...' : 'Submit Review'}
                  </button>
                </div>
              </form>
            ) : myReviews.length === 0 ? (
              <p
                data-testid="review-ineligible-message"
                className="font-body text-body-md text-text-secondary"
              >
                Only customers with a delivered order containing {pizzaName} can submit a review.
              </p>
            ) : null}
          </>
        )}
      </div>

      {/* Approved Public Reviews List */}
      <div className="border-t border-border pt-gutter-md flex flex-col gap-gutter-md">
        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState
            title="Could not load reviews"
            message={error}
            onRetry={() => void loadPublicReviews(page)}
          />
        ) : reviews.length === 0 ? (
          <EmptyState
            icon="star"
            title="No approved reviews yet"
            description={`Be the first customer to review ${pizzaName} after your order is delivered.`}
          />
        ) : (
          <>
            <div className="flex flex-col divide-y divide-border">
              {reviews.map((rev) => (
                <article key={rev.id} className="py-gutter-md flex flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm">
                      <span className="font-title text-title-sm text-on-surface">
                        {rev.authorName}
                      </span>
                      <StarDisplay rating={rev.rating} />
                    </div>
                    <time
                      dateTime={rev.createdAt}
                      className="font-body text-body-sm text-text-secondary"
                    >
                      {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                        dateStyle: 'medium',
                      })}
                    </time>
                  </div>
                  {rev.comment && (
                    <p className="font-body text-body-md text-on-surface-variant">{rev.comment}</p>
                  )}
                </article>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-gutter-md">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded border border-border bg-surface hover:bg-surface-variant disabled:opacity-50 font-label text-label-md"
                >
                  <Icon name="arrow_back" size={16} />
                  <span>Previous</span>
                </button>
                <span className="font-label text-label-md text-text-secondary tabular-nums">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded border border-border bg-surface hover:bg-surface-variant disabled:opacity-50 font-label text-label-md"
                >
                  <span>Next</span>
                  <Icon name="arrow_forward" size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
