import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import type { ApiError } from '../services/apiClient';
import { orderService } from '../services/orderService';
import type { BackendOrder, BackendOrderStatus } from '../types/api';
import { formatInr } from '../utils/currency';

function statusBadgeClass(status: BackendOrderStatus): string {
  switch (status) {
    case 'Delivered':
    case 'Out for Delivery':
      return 'bg-success-container text-on-success-container';
    case 'In Kitchen':
    case 'Pending Payment':
      return 'bg-warning-container text-on-warning-container';
    case 'Received':
      return 'bg-secondary-container text-on-secondary-container';
    default:
      return 'bg-error-container text-on-error-container';
  }
}

export function OrdersPage() {
  const [orders, setOrders] = useState<BackendOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async (signal?: AbortSignal, isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const list = await orderService.getOrders(20, signal);
      setOrders(list);
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
        return;
      }
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Unable to load your order history.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadOrders(controller.signal);
    return () => controller.abort();
  }, [loadOrders]);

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
              Order History
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Track active kitchen orders and review your past SLICECRAFT purchases.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              disabled={loading || refreshing}
              onClick={() => void loadOrders(undefined, true)}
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

        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState
            title="Could not load orders"
            message={error}
            onRetry={() => void loadOrders()}
          />
        ) : orders.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title="No orders yet"
            description="When you place your first SLICECRAFT order, you can track its live status and payment verification here."
            actionLabel="Explore Menu"
            actionTo="/menu"
          />
        ) : (
          <div className="grid grid-cols-1 gap-gutter-md">
            {orders.map((order) => {
              const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
              const createdLabel = new Date(order.createdAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              });
              return (
                <article
                  key={order.id}
                  className="bg-surface border border-border rounded-md p-gutter-lg shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <span className="font-mono text-mono-md text-on-surface font-bold">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${statusBadgeClass(
                          order.status,
                        )}`}
                      >
                        {order.status}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm">
                        {order.payment.status}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-text-secondary">
                      Placed on {createdLabel} • {itemCount} {itemCount === 1 ? 'item' : 'items'}
                    </p>
                    <p className="font-body text-body-md text-on-surface">
                      {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-gutter-md shrink-0">
                    <div className="text-left md:text-right">
                      <span className="block font-label text-label-sm text-text-secondary">
                        Total
                      </span>
                      <span className="font-headline text-headline-md text-on-surface tabular-nums">
                        {formatInr(order.totalInr)}
                      </span>
                    </div>
                    <Link
                      to={`/orders/${order.id}`}
                      className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md"
                    >
                      <span>View Details</span>
                      <Icon name="arrow_forward" size={16} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
