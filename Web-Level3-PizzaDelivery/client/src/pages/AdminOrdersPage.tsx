import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { useToast } from '../contexts/ToastContext';
import { adminService } from '../services/adminService';
import type { ApiError } from '../services/apiClient';
import {
  VALID_ORDER_TRANSITIONS,
  type BackendOrder,
  type BackendOrderStatus,
} from '../types/api';
import { formatInr } from '../utils/currency';

const STATUS_FILTERS: readonly ('ALL' | BackendOrderStatus)[] = [
  'ALL',
  'Pending Payment',
  'Received',
  'In Kitchen',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Failed',
];

export function AdminOrdersPage() {
  const { showToast } = useToast();

  const [orders, setOrders] = useState<BackendOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | BackendOrderStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transitioning, setTransitioning] = useState(false);

  const [pendingTransition, setPendingTransition] = useState<{
    order: BackendOrder;
    nextStatus: BackendOrderStatus;
  } | null>(null);

  const loadOrders = useCallback(
    async (signal?: AbortSignal, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const list = await adminService.getOrders(
          statusFilter === 'ALL' ? { limit: 50 } : { status: statusFilter, limit: 50 },
          signal,
        );
        setOrders(list);
      } catch (err) {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        const apiErr = err as ApiError;
        setError(apiErr.message ?? 'Unable to load orders.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [statusFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOrders(controller.signal);
    return () => controller.abort();
  }, [loadOrders]);

  const handleConfirmTransition = async () => {
    if (!pendingTransition) return;
    setTransitioning(true);
    try {
      const updated = await adminService.transitionOrderStatus(
        pendingTransition.order.id,
        pendingTransition.nextStatus,
        `Updated by admin to ${pendingTransition.nextStatus}`,
      );
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      showToast({
        title: `Order ${updated.orderNumber} updated`,
        description: `Status changed to ${updated.status}.`,
        variant: 'success',
      });
      setPendingTransition(null);
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({
        title: 'Status transition rejected',
        description: apiErr.message ?? 'Operation not permitted.',
        variant: 'error',
      });
    } finally {
      setTransitioning(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      <AdminSidebar />
      <main
        id="main-content"
        className="flex-1 min-w-0 p-gutter-md md:p-gutter-xl flex flex-col gap-gutter-lg max-w-[1280px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Order Management
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Advance paid orders through kitchen preparation and delivery. Unpaid orders cannot be
              marked paid by admins.
            </p>
          </div>
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadOrders(undefined, true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-60 font-label text-label-md"
          >
            <Icon name="history" size={18} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {/* Status Filter Tabs */}
        <div role="tablist" aria-label="Filter orders by status" className="flex flex-wrap gap-gutter-xs">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              role="tab"
              aria-selected={statusFilter === st}
              onClick={() => setStatusFilter(st)}
              className={
                statusFilter === st
                  ? 'px-3 py-1.5 min-h-[40px] rounded-full bg-primary text-on-primary font-label text-label-sm'
                  : 'px-3 py-1.5 min-h-[40px] rounded-full bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-sm'
              }
            >
              {st === 'ALL' ? 'All Orders' : st}
            </button>
          ))}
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
            title="No orders match this filter"
            description="Orders matching the selected status will appear here."
          />
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {orders.map((order) => {
              const allowedNext = VALID_ORDER_TRANSITIONS[order.status] ?? [];
              return (
                <article
                  key={order.id}
                  className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="font-mono text-mono-md font-bold text-on-surface hover:text-primary-hover"
                      >
                        {order.orderNumber}
                      </Link>
                      <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                        {order.status}
                      </span>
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
                    <p className="font-body text-body-md text-on-surface">
                      {order.customerName} • {order.phone} •{' '}
                      <strong className="tabular-nums">{formatInr(order.totalInr)}</strong>
                    </p>
                    <p className="font-body text-body-md text-text-secondary">
                      {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                    {allowedNext.map((nextStatus) => (
                      <button
                        key={nextStatus}
                        type="button"
                        onClick={() => setPendingTransition({ order, nextStatus })}
                        className={`px-3 py-2 min-h-[40px] rounded font-label text-label-sm ${
                          nextStatus === 'Cancelled' || nextStatus === 'Failed'
                            ? 'border border-error/40 text-error hover:bg-error-container'
                            : 'bg-primary text-on-primary hover:bg-primary-hover'
                        }`}
                      >
                        Mark {nextStatus}
                      </button>
                    ))}
                    <Link
                      to={`/admin/orders/${order.id}`}
                      className="px-3 py-2 min-h-[40px] rounded border border-border hover:bg-surface-variant font-label text-label-sm inline-flex items-center gap-1"
                    >
                      <span>Details</span>
                      <Icon name="arrow_forward" size={14} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <ConfirmDialog
          open={Boolean(pendingTransition)}
          title="Confirm Order Status Change"
          description={
            pendingTransition
              ? `Transition order ${pendingTransition.order.orderNumber} from "${pendingTransition.order.status}" to "${pendingTransition.nextStatus}"?`
              : ''
          }
          confirmLabel={`Mark ${pendingTransition?.nextStatus ?? ''}`}
          variant={
            pendingTransition?.nextStatus === 'Cancelled' ||
            pendingTransition?.nextStatus === 'Failed'
              ? 'danger'
              : 'primary'
          }
          busy={transitioning}
          onConfirm={() => void handleConfirmTransition()}
          onCancel={() => setPendingTransition(null)}
        />
      </main>
    </div>
  );
}
