import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { adminService } from '../services/adminService';
import type { ApiError } from '../services/apiClient';
import type { BackendOrder, LowStockAlert } from '../types/api';
import { formatInr } from '../utils/currency';

export function AdminDashboardPage() {
  const [orders, setOrders] = useState<BackendOrder[]>([]);
  const [alerts, setAlerts] = useState<LowStockAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (signal?: AbortSignal, isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [orderList, alertList] = await Promise.all([
        adminService.getOrders({ limit: 100 }, signal),
        adminService.getLowStockAlerts(signal),
      ]);
      setOrders(orderList);
      setAlerts(alertList);
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
        return;
      }
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Unable to load dashboard metrics.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const metrics = useMemo(() => {
    const pendingPayment = orders.filter((o) => o.status === 'Pending Payment').length;
    const inPreparation = orders.filter(
      (o) => o.status === 'Received' || o.status === 'In Kitchen',
    ).length;
    const outForDelivery = orders.filter((o) => o.status === 'Out for Delivery').length;
    const delivered = orders.filter((o) => o.status === 'Delivered').length;
    return {
      total: orders.length,
      pendingPayment,
      inPreparation,
      outForDelivery,
      delivered,
      lowStock: alerts.length,
    };
  }, [orders, alerts]);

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
              Operations Dashboard
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Live order counts and low-stock ingredient alerts from SLICECRAFT backend.
            </p>
          </div>
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadDashboard(undefined, true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-60 font-label text-label-md"
          >
            <Icon name="history" size={18} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState
            title="Could not load dashboard"
            message={error}
            onRetry={() => void loadDashboard()}
          />
        ) : (
          <>
            {/* KPI Grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
              <div className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-text-secondary">Total Orders</span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {metrics.total}
                </span>
              </div>
              <div className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-text-secondary">
                  Pending Payment
                </span>
                <span className="font-headline text-headline-md text-warning tabular-nums">
                  {metrics.pendingPayment}
                </span>
              </div>
              <div className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-text-secondary">In Preparation</span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {metrics.inPreparation}
                </span>
              </div>
              <div className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-text-secondary">
                  Out for Delivery
                </span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {metrics.outForDelivery}
                </span>
              </div>
              <div className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-text-secondary">Completed</span>
                <span className="font-headline text-headline-md text-success tabular-nums">
                  {metrics.delivered}
                </span>
              </div>
              <div className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-text-secondary">Low-Stock Items</span>
                <span className="font-headline text-headline-md text-error tabular-nums">
                  {metrics.lowStock}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              {/* Recent Orders */}
              <section className="lg:col-span-7 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-headline text-headline-md text-on-surface">Recent Orders</h2>
                  <Link
                    to="/admin/orders"
                    className="font-label text-label-md text-primary-hover hover:underline"
                  >
                    Manage all
                  </Link>
                </div>

                {orders.length === 0 ? (
                  <EmptyState
                    icon="receipt_long"
                    title="No orders found"
                    description="Customer orders will appear here as soon as they are placed."
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {orders.slice(0, 6).map((order) => (
                      <div
                        key={order.id}
                        className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
                      >
                        <div>
                          <Link
                            to={`/admin/orders/${order.id}`}
                            className="font-mono text-mono-md font-bold text-on-surface hover:text-primary-hover"
                          >
                            {order.orderNumber}
                          </Link>
                          <p className="font-body text-body-md text-text-secondary">
                            {order.customerName} • {order.status} • {order.payment.status}
                          </p>
                        </div>
                        <span className="font-title text-title-md text-on-surface tabular-nums">
                          {formatInr(order.totalInr)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Low-Stock Alerts */}
              <section className="lg:col-span-5 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-headline text-headline-md text-on-surface">
                    Low-Stock Alerts
                  </h2>
                  <Link
                    to="/admin/inventory"
                    className="font-label text-label-md text-primary-hover hover:underline"
                  >
                    Restock
                  </Link>
                </div>

                {alerts.length === 0 ? (
                  <div className="p-gutter-md rounded-md bg-success-container text-on-success-container flex items-center gap-gutter-sm">
                    <Icon name="check_circle" size={18} />
                    <span className="font-body text-body-md">
                      All active ingredients are above their low-stock thresholds.
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {alerts.map((alert) => (
                      <div
                        key={alert.ingredientId}
                        className="p-gutter-sm rounded border border-border bg-warning-container/40 flex items-center justify-between gap-gutter-sm"
                      >
                        <div>
                          <p className="font-title text-title-md text-on-surface">
                            {alert.ingredientName}
                          </p>
                          <p className="font-body text-body-md text-text-secondary tabular-nums">
                            {alert.stockQuantity} {alert.unit} left (threshold:{' '}
                            {alert.lowStockThreshold} {alert.unit})
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                            alert.status === 'out_of_stock'
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {alert.status === 'out_of_stock' ? 'Out of Stock' : 'Low Stock'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
