import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Icon } from '../components/common/Icon';
import { ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { useToast } from '../contexts/ToastContext';
import { adminService } from '../services/adminService';
import type { ApiError } from '../services/apiClient';
import {
  VALID_ORDER_TRANSITIONS,
  type BackendOrder,
  type BackendOrderStatus,
} from '../types/api';
import { formatInr } from '../utils/currency';

export function AdminOrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { showToast } = useToast();

  const [order, setOrder] = useState<BackendOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [pendingNextStatus, setPendingNextStatus] = useState<BackendOrderStatus | null>(null);
  const [transitioning, setTransitioning] = useState(false);

  const loadOrder = useCallback(
    async (signal?: AbortSignal) => {
      if (!orderId) {
        setError('Order ID is missing.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const fetched = await adminService.getOrderById(orderId, signal);
        setOrder(fetched);
      } catch (err) {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        const apiErr = err as ApiError;
        setError(apiErr.message ?? 'Unable to load order.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orderId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOrder(controller.signal);
    return () => controller.abort();
  }, [loadOrder]);

  const handleConfirm = async () => {
    if (!order || !pendingNextStatus) return;
    setTransitioning(true);
    try {
      const updated = await adminService.transitionOrderStatus(
        order.id,
        pendingNextStatus,
        note.trim(),
      );
      setOrder(updated);
      setNote('');
      setPendingNextStatus(null);
      showToast({
        title: `Order ${updated.orderNumber} updated`,
        description: `Status is now ${updated.status}.`,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({ title: 'Transition failed', description: apiErr.message, variant: 'error' });
    } finally {
      setTransitioning(false);
    }
  };

  const allowedNext = order ? VALID_ORDER_TRANSITIONS[order.status] ?? [] : [];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      <AdminSidebar />
      <main id="main-content" className="flex-1 min-w-0 p-gutter-md md:p-gutter-xl flex flex-col gap-gutter-lg max-w-[1180px]">
        <div className="flex items-center justify-between gap-gutter-md">
          <div>
            <span className="font-mono text-mono-md text-text-secondary">
              {order?.orderNumber ?? 'Order'}
            </span>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Admin Order Inspection
            </h1>
          </div>
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md"
          >
            <Icon name="arrow_back" size={18} />
            <span>All Orders</span>
          </Link>
        </div>

        {loading ? (
          <PageSkeleton />
        ) : error || !order ? (
          <ErrorState
            title="Could not load order"
            message={error ?? 'Order not found.'}
            onRetry={() => void loadOrder()}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <section className="bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Order Items ({order.items.length})
                </h2>
                <div className="divide-y divide-border">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="py-gutter-sm flex items-start justify-between gap-gutter-md"
                    >
                      <div>
                        <p className="font-title text-title-md text-on-surface">
                          {item.quantity}x {item.name}
                        </p>
                        <p className="font-body text-body-md text-text-secondary">
                          {item.description}
                        </p>
                      </div>
                      <span className="font-title text-title-md tabular-nums">
                        {formatInr(item.lineTotalInr)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Status Transitions
                </h2>
                {allowedNext.length === 0 ? (
                  <p className="font-body text-body-md text-text-secondary">
                    This order is in a terminal state (<strong>{order.status}</strong>).
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">Transition Note (optional)</span>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Dispatched with rider"
                        className="min-h-[40px] px-3 rounded border border-border bg-surface"
                      />
                    </label>
                    <div className="flex flex-wrap gap-gutter-sm">
                      {allowedNext.map((nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          onClick={() => setPendingNextStatus(nextStatus)}
                          className={`px-gutter-md py-2 min-h-[44px] rounded font-label text-label-md ${
                            nextStatus === 'Cancelled' || nextStatus === 'Failed'
                              ? 'border border-error/40 text-error hover:bg-error-container'
                              : 'bg-primary text-on-primary hover:bg-primary-hover'
                          }`}
                        >
                          Mark {nextStatus}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>

            <aside className="lg:col-span-5 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-md text-on-surface">
                Customer &amp; Payment
              </h2>
              <div className="text-body-md flex flex-col gap-1">
                <p className="font-title text-title-md text-on-surface">{order.customerName}</p>
                <p className="text-on-surface-variant">{order.phone}</p>
                <p className="text-on-surface-variant">{order.deliveryAddress}</p>
              </div>
              <div className="pt-gutter-sm border-t border-border flex flex-col gap-1 text-body-md">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Order Status</span>
                  <span className="font-label">{order.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Payment Status</span>
                  <span className="font-label">{order.payment.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Verified by Backend</span>
                  <span className="font-label">
                    {order.payment.verifiedByBackend ? 'Yes' : 'No'}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-border font-title text-title-md">
                  <span>Total</span>
                  <span className="tabular-nums">{formatInr(order.totalInr)}</span>
                </div>
              </div>
            </aside>
          </div>
        )}

        <ConfirmDialog
          open={Boolean(pendingNextStatus)}
          title="Confirm Order Status Change"
          description={`Transition order ${order?.orderNumber ?? ''} to "${pendingNextStatus ?? ''}"?`}
          confirmLabel={`Mark ${pendingNextStatus ?? ''}`}
          variant={
            pendingNextStatus === 'Cancelled' || pendingNextStatus === 'Failed'
              ? 'danger'
              : 'primary'
          }
          busy={transitioning}
          onConfirm={() => void handleConfirm()}
          onCancel={() => setPendingNextStatus(null)}
        />
      </main>
    </div>
  );
}
