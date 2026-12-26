import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { Icon } from '../components/common/Icon';
import { ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { adminService } from '../services/adminService';
import type { ApiError } from '../services/apiClient';
import type { BackendOrder, LowStockAlert } from '../types/api';

export function AdminSettingsPage() {
  const [alerts, setAlerts] = useState<LowStockAlert[]>([]);
  const [orders, setOrders] = useState<BackendOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [lowStock, recentOrders] = await Promise.all([
        adminService.getLowStockAlerts(signal),
        adminService.getOrders({ limit: 50 }, signal),
      ]);
      setAlerts(lowStock);
      setOrders(recentOrders);
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
        return;
      }
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Unable to load operational alerts.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadAlerts(controller.signal);
    return () => controller.abort();
  }, [loadAlerts]);

  const activeNewOrders = orders.filter((o) => o.status === 'Received');
  const reconciliationOrders = orders.filter((o) => o.payment.needsReconciliation);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      <AdminSidebar />
      <main id="main-content" className="flex-1 min-w-0 p-gutter-md md:p-gutter-xl flex flex-col gap-gutter-lg max-w-[1100px]">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Operational Alerts
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              New kitchen orders, payment reconciliation flags, and low-stock ingredient warnings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAlerts()}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md"
          >
            <Icon name="history" size={18} />
            <span>Refresh Alerts</span>
          </button>
        </div>

        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState
            title="Could not load alerts"
            message={error}
            onRetry={() => void loadAlerts()}
          />
        ) : (
          <div className="grid grid-cols-1 gap-gutter-lg">
            <section className="bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-on-surface">
                  New Orders Ready for Kitchen ({activeNewOrders.length})
                </h2>
                <Link
                  to="/admin/orders"
                  className="font-label text-label-md text-primary-hover hover:underline"
                >
                  Open Order Management
                </Link>
              </div>
              {activeNewOrders.length === 0 ? (
                <p className="font-body text-body-md text-text-secondary">
                  No unstarted paid orders waiting in the queue.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {activeNewOrders.map((order) => (
                    <div
                      key={order.id}
                      className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <div>
                        <span className="font-mono text-mono-md font-bold text-on-surface">
                          {order.orderNumber}
                        </span>
                        <p className="font-body text-body-md text-text-secondary">
                          {order.customerName} • {order.items.length} line item(s)
                        </p>
                      </div>
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-md"
                      >
                        Inspect
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {reconciliationOrders.length > 0 && (
              <section className="bg-surface border border-warning rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Payment Reconciliation Required ({reconciliationOrders.length})
                </h2>
                {reconciliationOrders.map((order) => (
                  <div
                    key={order.id}
                    className="p-gutter-sm rounded bg-warning-container text-on-warning-container flex items-center justify-between gap-gutter-sm"
                  >
                    <span>
                      {order.orderNumber}: {order.payment.finalizationError ?? 'Needs review'}
                    </span>
                    <Link
                      to={`/admin/orders/${order.id}`}
                      className="font-label text-label-md underline"
                    >
                      View Order
                    </Link>
                  </div>
                ))}
              </section>
            )}

            <section className="bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Low-Stock Ingredient Warnings ({alerts.length})
                </h2>
                <Link
                  to="/admin/inventory"
                  className="font-label text-label-md text-primary-hover hover:underline"
                >
                  Open Inventory
                </Link>
              </div>
              {alerts.length === 0 ? (
                <p className="font-body text-body-md text-text-secondary">
                  No low-stock warnings right now.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {alerts.map((alert) => (
                    <div
                      key={alert.ingredientId}
                      className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <span className="font-title text-title-md text-on-surface">
                        {alert.ingredientName}
                      </span>
                      <span className="font-label text-label-md text-error tabular-nums">
                        {alert.stockQuantity} / {alert.lowStockThreshold} {alert.unit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
