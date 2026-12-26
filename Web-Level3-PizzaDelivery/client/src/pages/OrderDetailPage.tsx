import { Link, useParams } from 'react-router-dom';
import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { OrderStatusTimeline } from '../components/customer/OrderStatusTimeline';
import { useOrderPolling } from '../hooks/useOrderPolling';
import { formatInr } from '../utils/currency';

export function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const {
    order,
    loading,
    refreshing,
    error,
    errorStatus,
    refreshWarning,
    lastRefreshedAt,
    isPollingActive,
    statusAnnouncement,
    refresh,
  } = useOrderPolling(orderId);

  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />
      <main
        id="main-content"
        className="flex-1 max-w-[1180px] w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg"
      >
        <div role="status" aria-live="polite" className="sr-only">
          {statusAnnouncement}
        </div>

        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-mono-md text-text-secondary">
              {order
                ? `${order.orderNumber} • Placed ${new Date(order.createdAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}`
                : 'Order Details'}
            </span>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Order Details &amp; Tracking
            </h1>
            {order && (
              <div className="flex flex-wrap items-center gap-gutter-sm text-body-md text-text-secondary">
                {lastRefreshedAt && (
                  <span>
                    Last updated:{' '}
                    <time dateTime={lastRefreshedAt.toISOString()} className="font-mono text-mono-md">
                      {lastRefreshedAt.toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </time>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-variant text-on-surface-variant font-label text-label-sm">
                  {isPollingActive ? 'Auto-refreshing every 12s' : 'Tracking complete'}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {order && (
              <button
                type="button"
                disabled={loading || refreshing}
                onClick={() => void refresh()}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-60 font-label text-label-md"
              >
                <Icon name="history" size={18} />
                <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            )}
            <Link
              to="/orders"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md"
            >
              <Icon name="arrow_back" size={18} />
              <span>All Orders</span>
            </Link>
          </div>
        </div>

        {refreshWarning && order && (
          <div
            role="alert"
            className="p-gutter-md rounded-md bg-warning-container text-on-warning-container border border-warning/40 flex flex-wrap items-center justify-between gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <Icon name="warning" size={20} />
              <span className="font-body text-body-md">{refreshWarning}</span>
            </div>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void refresh()}
              className="px-3 py-1.5 min-h-[36px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-60 font-label text-label-sm"
            >
              Retry now
            </button>
          </div>
        )}

        {loading ? (
          <PageSkeleton />
        ) : errorStatus === 404 ? (
          <EmptyState
            icon="search_off"
            title="Order not found"
            description="We could not find an order matching that ID."
            actionLabel="Back to Orders"
            actionTo="/orders"
          />
        ) : errorStatus === 403 ? (
          <EmptyState
            icon="lock"
            title="Access denied"
            description="You do not have permission to view this order."
            actionLabel="Back to Orders"
            actionTo="/orders"
          />
        ) : error || !order ? (
          <ErrorState
            title="Could not load order"
            message={error ?? 'Order not found.'}
            onRetry={() => void refresh()}
          />
        ) : (
          <>
            <OrderStatusTimeline order={order} />

            {/* Items & Delivery / Payment Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              <section
                aria-labelledby="order-items-heading"
                className="lg:col-span-7 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
              >
                <h2 id="order-items-heading" className="font-headline text-headline-md text-on-surface">
                  Order Item Snapshots
                </h2>
                <div className="divide-y divide-border">
                  {order.items.map((item, idx) => {
                    const canReviewCatalogPizza =
                      order.status === 'Delivered' &&
                      item.itemType === 'catalog' &&
                      typeof item.pizzaId === 'string' &&
                      /^[a-zA-Z0-9_-]+$/.test(item.pizzaId.trim());
                    return (
                      <div
                        key={`${item.name}-${idx}`}
                        className="py-gutter-sm flex items-start justify-between gap-gutter-md"
                      >
                        <div className="flex flex-col gap-1">
                          <p className="font-title text-title-md text-on-surface">
                            {item.quantity}x {item.name}
                          </p>
                          {item.description && (
                            <p className="font-body text-body-md text-text-secondary">
                              {item.description}
                            </p>
                          )}
                          {item.ingredientSnapshots.length > 0 && (
                            <p className="font-body text-body-md text-on-surface-variant">
                              Ingredients:{' '}
                              {item.ingredientSnapshots.map((ing) => ing.name).join(', ')}
                            </p>
                          )}
                          {canReviewCatalogPizza && item.pizzaId && (
                            <div className="pt-1">
                              <Link
                                to={`/menu/${encodeURIComponent(item.pizzaId.trim())}`}
                                className="inline-flex items-center gap-1.5 font-label text-label-md text-primary-hover hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
                              >
                                <Icon name="star" size={14} />
                                <span>Review this pizza</span>
                              </Link>
                            </div>
                          )}
                        </div>
                        <span className="font-title text-title-md text-on-surface tabular-nums shrink-0">
                          {formatInr(item.lineTotalInr)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <aside
                aria-labelledby="delivery-payment-heading"
                className="lg:col-span-5 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
              >
                <h2 id="delivery-payment-heading" className="font-headline text-headline-md text-on-surface">
                  Delivery &amp; Payment
                </h2>
                <div className="text-body-md text-on-surface-variant flex flex-col gap-1">
                  <p className="font-title text-title-md text-on-surface">{order.customerName}</p>
                  <p>{order.phone}</p>
                  <p>{order.deliveryAddress}</p>
                </div>

                <div className="pt-gutter-sm border-t border-border flex flex-col gap-gutter-xs text-body-md">
                  <div className="flex justify-between items-center">
                    <span className="text-text-secondary">Payment Status</span>
                    <span
                      className={`px-2 py-0.5 rounded font-label text-label-sm ${
                        order.payment.status === 'Paid (Test Mode)'
                          ? 'bg-success-container text-on-success-container'
                          : order.payment.status === 'Pending'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-error-container text-on-error-container'
                      }`}
                    >
                      {order.payment.status}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-secondary">Backend Verified</span>
                    <span className="font-label text-on-surface">
                      {order.payment.verifiedByBackend ? 'Yes' : 'No'}
                    </span>
                  </div>
                  {order.payment.verifiedAt && (
                    <div className="flex justify-between gap-2">
                      <span className="text-text-secondary shrink-0">Verified At</span>
                      <time
                        dateTime={order.payment.verifiedAt}
                        className="font-mono text-mono-md text-on-surface truncate"
                      >
                        {new Date(order.payment.verifiedAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </time>
                    </div>
                  )}
                  {order.payment.needsReconciliation && (
                    <div
                      role="alert"
                      className="mt-1 p-2 rounded bg-warning-container text-on-warning-container font-body text-body-md"
                    >
                      Payment reconciliation in progress:{' '}
                      {order.payment.finalizationError ??
                        'Contact support if status does not update.'}
                    </div>
                  )}
                  {order.payment.razorpayOrderId && (
                    <div className="flex justify-between gap-2">
                      <span className="text-text-secondary shrink-0">Razorpay Order</span>
                      <span className="font-mono text-mono-md text-on-surface truncate">
                        {order.payment.razorpayOrderId}
                      </span>
                    </div>
                  )}
                  {order.payment.razorpayPaymentId && (
                    <div className="flex justify-between gap-2">
                      <span className="text-text-secondary shrink-0">Payment ID</span>
                      <span className="font-mono text-mono-md text-on-surface truncate">
                        {order.payment.razorpayPaymentId}
                      </span>
                    </div>
                  )}
                  {order.payment.verifiedByBackend &&
                    order.payment.status === 'Paid (Test Mode)' &&
                    !order.payment.needsReconciliation &&
                    order.status !== 'Pending Payment' &&
                    order.status !== 'Cancelled' &&
                    order.status !== 'Failed' && (
                      <div className="pt-2 mt-1 border-t border-border flex items-center justify-between gap-2">
                        <span className="text-text-secondary">SLICECRAFT Rewards</span>
                        <Link
                          to="/loyalty"
                          className="inline-flex items-center gap-1 font-label text-label-md text-primary-hover hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
                        >
                          <Icon name="award" size={14} />
                          <span>View Rewards</span>
                        </Link>
                      </div>
                    )}
                </div>

                <div className="pt-gutter-sm border-t border-border flex flex-col gap-gutter-xs text-body-md">
                  <div className="flex justify-between">
                    <span className="text-text-secondary">Subtotal</span>
                    <span className="tabular-nums">{formatInr(order.subtotalInr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-secondary">Delivery Fee</span>
                    <span className="tabular-nums">{formatInr(order.deliveryFeeInr)}</span>
                  </div>
                  <div className="flex justify-between pt-gutter-xs border-t border-border font-title text-title-md text-on-surface">
                    <span>Total</span>
                    <span className="tabular-nums">{formatInr(order.totalInr)}</span>
                  </div>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
