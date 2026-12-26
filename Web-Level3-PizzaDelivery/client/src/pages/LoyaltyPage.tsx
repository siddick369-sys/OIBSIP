import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import type { ApiError } from '../services/apiClient';
import { loyaltyService } from '../services/loyaltyService';
import type {
  LoyaltyAccountSummary,
  LoyaltyReward,
  LoyaltyTransaction,
  LoyaltyTransactionType,
} from '../types/api';

const PAGE_LIMIT = 10;

function transactionBadge(type: LoyaltyTransactionType): { label: string; className: string } {
  switch (type) {
    case 'EARN':
      return {
        label: 'Earned',
        className: 'bg-success-container text-on-success-container',
      };
    case 'REVERSAL':
      return {
        label: 'Reversed',
        className: 'bg-error-container text-on-error-container',
      };
    case 'REDEEM':
      return {
        label: 'Redeemed',
        className: 'bg-secondary-container text-on-secondary-container',
      };
    default:
      return {
        label: 'Adjustment',
        className: 'bg-surface-variant text-on-surface-variant',
      };
  }
}

export function LoyaltyPage() {
  const [summary, setSummary] = useState<LoyaltyAccountSummary | null>(null);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [redemptionSupported, setRedemptionSupported] = useState(false);
  const [transactions, setTransactions] = useState<LoyaltyTransaction[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalTransactions, setTotalTransactions] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);

  const loadLoyalty = useCallback(
    async (targetPage: number, signal?: AbortSignal, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setRefreshWarning(null);

      try {
        const [summaryRes, rewardsRes, txRes] = await Promise.all([
          loyaltyService.getSummary(signal),
          loyaltyService.getRewards(signal),
          loyaltyService.getTransactions(targetPage, PAGE_LIMIT, signal),
        ]);

        if (signal?.aborted) return;

        setSummary(summaryRes);
        setRewards(rewardsRes.rewards);
        setRedemptionSupported(rewardsRes.redemptionSupported);
        setTransactions(txRes.transactions);
        setPage(txRes.pagination.page);
        setTotalPages(txRes.pagination.totalPages);
        setTotalTransactions(txRes.pagination.total);
      } catch (err) {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        const apiErr = err as ApiError;
        const message = apiErr.message ?? 'Unable to load your loyalty rewards.';
        if (isRefresh && summary !== null) {
          setRefreshWarning(message);
        } else {
          setError(message);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [summary],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadLoyalty(page, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleRefresh = () => {
    if (loading || refreshing) return;
    void loadLoyalty(page, undefined, true);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />
      <main
        id="main-content"
        className="flex-1 max-w-[1100px] w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              SLICECRAFT Rewards
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Track your verified loyalty points, eligible reward tiers, and point ledger history.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              disabled={loading || refreshing}
              onClick={handleRefresh}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-60 font-label text-label-md"
            >
              <Icon name="history" size={18} />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <Link
              to="/menu"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              <Icon name="local_pizza" size={18} />
              <span>Order Pizza</span>
            </Link>
          </div>
        </div>

        {refreshWarning && (
          <div
            role="alert"
            className="rounded-md border border-warning bg-warning-container text-on-warning-container px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
          >
            <span className="font-body text-body-md">{refreshWarning}</span>
            <button
              type="button"
              onClick={handleRefresh}
              className="font-label text-label-md underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !summary ? (
          <PageSkeleton />
        ) : error && !summary ? (
          <ErrorState
            title="Could not load loyalty rewards"
            message={error}
            onRetry={() => void loadLoyalty(page)}
          />
        ) : summary ? (
          <>
            {/* Balance & Earning Policy */}
            <section
              aria-labelledby="loyalty-balance-heading"
              className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-primary/10 text-primary">
                    <Icon name="award" size={22} />
                  </span>
                  <div>
                    <h2
                      id="loyalty-balance-heading"
                      className="font-label text-label-sm text-text-secondary uppercase tracking-wider"
                    >
                      Available Balance
                    </h2>
                    <p
                      data-testid="loyalty-balance-points"
                      className="font-headline text-headline-lg text-on-surface tabular-nums"
                    >
                      {summary.balancePoints} pts
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-lg">
                  <div>
                    <span className="block font-label text-label-sm text-text-secondary">
                      Lifetime Earned
                    </span>
                    <span className="font-title text-title-md text-on-surface tabular-nums">
                      {summary.lifetimeEarnedPoints} pts
                    </span>
                  </div>
                  <div>
                    <span className="block font-label text-label-sm text-text-secondary">
                      Reversed
                    </span>
                    <span className="font-title text-title-md text-on-surface tabular-nums">
                      {summary.lifetimeReversedPoints} pts
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t border-border pt-gutter-sm flex flex-col gap-1">
                <p className="font-body text-body-md text-on-surface-variant">
                  <strong>How points work:</strong> Earn {summary.policy.pointsPerUnit}{' '}
                  {summary.policy.pointsPerUnit === 1 ? 'point' : 'points'} for every ₹
                  {summary.policy.inrPerUnit} of eligible pizza subtotal (minimum ₹
                  {summary.policy.minOrderSubtotalInr}, excluding delivery fees). Points are
                  credited only after payment verification and are automatically reversed if a paid
                  order is cancelled.
                </p>
                {!redemptionSupported && (
                  <p className="font-body text-body-sm text-text-secondary">
                    Online checkout redemption is not enabled yet. Reward tiers below show your
                    current eligibility.
                  </p>
                )}
              </div>
            </section>

            {/* Available Rewards */}
            <section aria-labelledby="rewards-heading" className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 id="rewards-heading" className="font-headline text-headline-md text-on-surface">
                  Available Rewards
                </h2>
                <span className="font-label text-label-sm text-text-secondary">
                  {rewards.length} {rewards.length === 1 ? 'tier' : 'tiers'}
                </span>
              </div>

              {rewards.length === 0 ? (
                <EmptyState
                  icon="gift"
                  title="No rewards configured"
                  description="Reward tiers are not available right now. Check back soon."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  {rewards.map((reward) => (
                    <article
                      key={reward.id}
                      className="bg-surface border border-border rounded-md p-gutter-md shadow-sm flex flex-col justify-between gap-gutter-sm"
                    >
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex items-start justify-between gap-gutter-sm">
                          <h3 className="font-title text-title-md text-on-surface">
                            {reward.title}
                          </h3>
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-surface-variant text-on-surface font-mono text-mono-sm shrink-0 tabular-nums">
                            {reward.pointsRequired} pts
                          </span>
                        </div>
                        <p className="font-body text-body-md text-on-surface-variant">
                          {reward.description}
                        </p>
                      </div>

                      <div className="pt-gutter-xs border-t border-border flex items-center justify-between">
                        {reward.eligible ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                            <Icon name="check_circle" size={14} />
                            <span>Eligible</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-variant text-on-surface-variant font-label text-label-sm tabular-nums">
                            {reward.pointsNeeded} pts away
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Transaction History */}
            <section aria-labelledby="tx-history-heading" className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <h2
                  id="tx-history-heading"
                  className="font-headline text-headline-md text-on-surface"
                >
                  Points History
                </h2>
                <span className="font-label text-label-sm text-text-secondary tabular-nums">
                  {totalTransactions} {totalTransactions === 1 ? 'entry' : 'entries'}
                </span>
              </div>

              {transactions.length === 0 ? (
                <EmptyState
                  icon="award"
                  title="No points activity yet"
                  description="Complete a verified pizza order to start earning SLICECRAFT loyalty points."
                  actionLabel="Explore Menu"
                  actionTo="/menu"
                />
              ) : (
                <>
                  <div className="bg-surface border border-border rounded-md divide-y divide-border shadow-sm">
                    {transactions.map((tx) => {
                      const badge = transactionBadge(tx.type);
                      const createdLabel = new Date(tx.createdAt).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      });
                      const signedPoints = tx.points > 0 ? `+${tx.points}` : `${tx.points}`;
                      return (
                        <div
                          key={tx.id}
                          className="p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                        >
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-gutter-sm">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              {tx.orderNumber && tx.orderId && (
                                <Link
                                  to={`/orders/${tx.orderId}`}
                                  className="font-mono text-mono-sm text-primary-hover hover:underline"
                                >
                                  {tx.orderNumber}
                                </Link>
                              )}
                              <span className="font-body text-body-sm text-text-secondary">
                                {createdLabel}
                              </span>
                            </div>
                            <p className="font-body text-body-md text-on-surface">
                              {tx.description}
                            </p>
                          </div>

                          <div className="sm:text-right shrink-0">
                            <span
                              className={`font-headline text-title-lg tabular-nums ${
                                tx.points > 0 ? 'text-success' : 'text-error'
                              }`}
                            >
                              {signedPoints} pts
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between gap-gutter-md">
                      <button
                        type="button"
                        disabled={page <= 1 || loading || refreshing}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-50 font-label text-label-md"
                      >
                        <Icon name="arrow_back" size={16} />
                        <span>Previous</span>
                      </button>
                      <span className="font-label text-label-md text-text-secondary tabular-nums">
                        Page {page} of {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages || loading || refreshing}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-50 font-label text-label-md"
                      >
                        <span>Next</span>
                        <Icon name="arrow_forward" size={16} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}
