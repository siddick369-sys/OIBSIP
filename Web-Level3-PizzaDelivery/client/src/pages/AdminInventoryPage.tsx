import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { useToast } from '../contexts/ToastContext';
import { adminService } from '../services/adminService';
import type { ApiError } from '../services/apiClient';
import type {
  CatalogIngredient,
  LowStockAlert,
  StockMovementEntity,
} from '../types/api';

type InventoryTab = 'stock' | 'movements';

export function AdminInventoryPage({ initialTab = 'stock' }: { initialTab?: InventoryTab }) {
  const { showToast } = useToast();

  const [tab, setTab] = useState<InventoryTab>(initialTab);
  const [ingredients, setIngredients] = useState<CatalogIngredient[]>([]);
  const [alerts, setAlerts] = useState<LowStockAlert[]>([]);
  const [movements, setMovements] = useState<StockMovementEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Adjustment form state
  const [selectedIngId, setSelectedIngId] = useState('');
  const [adjType, setAdjType] = useState<'Restock' | 'Manual Adjustment'>('Restock');
  const [adjDelta, setAdjDelta] = useState('10');
  const [adjReason, setAdjReason] = useState('');
  const [pendingAdjustment, setPendingAdjustment] = useState<{
    ingredientId: string;
    ingredientName: string;
    type: 'Restock' | 'Manual Adjustment';
    delta: number;
    reason: string;
  } | null>(null);

  const loadInventory = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [ingList, alertList, movList] = await Promise.all([
        adminService.getIngredients(undefined, signal),
        adminService.getLowStockAlerts(signal),
        adminService.getStockMovements({ limit: 100 }, signal),
      ]);
      setIngredients(ingList);
      setAlerts(alertList);
      setMovements(movList);
      if (ingList.length > 0) {
        setSelectedIngId((prev) => prev || ingList[0].id);
      }
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
        return;
      }
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Unable to load inventory data.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadInventory(controller.signal);
    return () => controller.abort();
  }, [loadInventory]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handleAdjustmentRequest = (e: FormEvent) => {
    e.preventDefault();
    const delta = Number(adjDelta);
    const ing = ingredients.find((i) => i.id === selectedIngId);
    if (!ing) return;
    if (!Number.isFinite(delta) || delta === 0) {
      showToast({ title: 'Delta must be a non-zero number', variant: 'error' });
      return;
    }
    if (adjType === 'Restock' && delta <= 0) {
      showToast({ title: 'Restock delta must be positive', variant: 'error' });
      return;
    }
    if (adjReason.trim().length < 3) {
      showToast({
        title: 'Reason required',
        description: 'Enter at least 3 characters explaining the adjustment.',
        variant: 'error',
      });
      return;
    }

    setPendingAdjustment({
      ingredientId: ing.id,
      ingredientName: ing.name,
      type: adjType,
      delta,
      reason: adjReason.trim(),
    });
  };

  const handleConfirmAdjustment = async () => {
    if (!pendingAdjustment) return;
    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `adj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      const result = await adminService.adjustStock({
        ingredientId: pendingAdjustment.ingredientId,
        type: pendingAdjustment.type,
        delta: pendingAdjustment.delta,
        reason: pendingAdjustment.reason,
        idempotencyKey,
      });

      setIngredients((prev) =>
        prev.map((i) => (i.id === result.ingredient.id ? result.ingredient : i)),
      );
      setMovements((prev) => [result.movement, ...prev]);
      const updatedAlerts = await adminService.getLowStockAlerts();
      setAlerts(updatedAlerts);

      setAdjReason('');
      setPendingAdjustment(null);
      showToast({
        title: 'Stock updated',
        description: `${result.ingredient.name} is now ${result.ingredient.stockQuantity} ${result.ingredient.unit}.`,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({ title: 'Adjustment failed', description: apiErr.message, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleThresholdUpdate = async (ingredientId: string, nextThreshold: number) => {
    if (!Number.isFinite(nextThreshold) || nextThreshold < 0) return;
    try {
      const updated = await adminService.updateThreshold(ingredientId, nextThreshold);
      setIngredients((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      const updatedAlerts = await adminService.getLowStockAlerts();
      setAlerts(updatedAlerts);
      showToast({
        title: 'Threshold updated',
        description: `${updated.name} low-stock threshold set to ${updated.lowStockThreshold}.`,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({ title: 'Update failed', description: apiErr.message, variant: 'error' });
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
              Inventory &amp; Stock Movements
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Monitor ingredient stock levels, low-stock alerts, and atomic stock adjustments.
            </p>
          </div>
          <div role="tablist" aria-label="Inventory views" className="flex gap-gutter-xs">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'stock'}
              onClick={() => setTab('stock')}
              className={
                tab === 'stock'
                  ? 'px-gutter-md py-2 min-h-[44px] rounded bg-primary text-on-primary font-label text-label-md'
                  : 'px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md'
              }
            >
              Stock &amp; Adjustments ({ingredients.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'movements'}
              onClick={() => setTab('movements')}
              className={
                tab === 'movements'
                  ? 'px-gutter-md py-2 min-h-[44px] rounded bg-primary text-on-primary font-label text-label-md'
                  : 'px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md'
              }
            >
              Movement History ({movements.length})
            </button>
          </div>
        </div>

        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState
            title="Could not load inventory"
            message={error}
            onRetry={() => void loadInventory()}
          />
        ) : (
          <>
            {/* Low-Stock Alert Banner */}
            {alerts.length > 0 && (
              <section
                aria-label="Low stock alerts"
                className="p-gutter-md rounded-lg border border-warning/40 bg-warning-container text-on-warning-container flex flex-col gap-gutter-xs"
              >
                <div className="flex items-center gap-gutter-xs font-title text-title-md">
                  <Icon name="warning" size={20} />
                  <span>{alerts.length} ingredient(s) below low-stock threshold</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {alerts.map((a) => (
                    <span
                      key={a.ingredientId}
                      className="px-2.5 py-1 rounded bg-surface/80 text-on-surface font-label text-label-sm tabular-nums"
                    >
                      {a.ingredientName}: {a.stockQuantity} {a.unit} (min {a.lowStockThreshold})
                    </span>
                  ))}
                </div>
              </section>
            )}

            {tab === 'stock' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                {/* Adjustment Form */}
                <form
                  onSubmit={handleAdjustmentRequest}
                  className="lg:col-span-4 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <h2 className="font-headline text-headline-md text-on-surface">
                    Adjust Stock
                  </h2>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Ingredient</span>
                    <select
                      value={selectedIngId}
                      onChange={(e) => setSelectedIngId(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    >
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} ({ing.stockQuantity} {ing.unit})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Adjustment Type</span>
                    <select
                      value={adjType}
                      onChange={(e) =>
                        setAdjType(e.target.value as 'Restock' | 'Manual Adjustment')
                      }
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    >
                      <option value="Restock">Restock (+)</option>
                      <option value="Manual Adjustment">Manual Adjustment (+/-)</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Quantity Delta</span>
                    <input
                      type="number"
                      step="0.001"
                      value={adjDelta}
                      onChange={(e) => setAdjDelta(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Reason</span>
                    <input
                      type="text"
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      placeholder="Morning supplier delivery"
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={submitting || ingredients.length === 0}
                    className="mt-2 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
                  >
                    Submit Adjustment
                  </button>
                </form>

                {/* Ingredient Stock List */}
                <div className="lg:col-span-8 flex flex-col gap-gutter-sm">
                  {ingredients.length === 0 ? (
                    <EmptyState
                      icon="inventory_2"
                      title="No ingredients found"
                      description="Add ingredients in Menu Catalog to manage their inventory."
                    />
                  ) : (
                    ingredients.map((ing) => {
                      const isOut = ing.stockQuantity <= 0;
                      const isLow = !isOut && ing.stockQuantity <= ing.lowStockThreshold;
                      return (
                        <article
                          key={ing.id}
                          className="bg-surface border border-border rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-title text-title-md text-on-surface">
                                {ing.name}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                                  isOut
                                    ? 'bg-error-container text-on-error-container'
                                    : isLow
                                      ? 'bg-warning-container text-on-warning-container'
                                      : 'bg-success-container text-on-success-container'
                                }`}
                              >
                                {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                              </span>
                            </div>
                            <p className="font-body text-body-md text-text-secondary tabular-nums">
                              Current: <strong>{ing.stockQuantity}</strong> {ing.unit} • Threshold:{' '}
                              {ing.lowStockThreshold} {ing.unit}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <label className="flex items-center gap-1.5 font-label text-label-sm text-text-secondary">
                              <span>Threshold:</span>
                              <input
                                type="number"
                                min="0"
                                defaultValue={ing.lowStockThreshold}
                                onBlur={(e) => {
                                  const nextVal = Number(e.target.value);
                                  if (nextVal !== ing.lowStockThreshold) {
                                    void handleThresholdUpdate(ing.id, nextVal);
                                  }
                                }}
                                className="w-20 min-h-[36px] px-2 rounded border border-border bg-surface text-on-surface tabular-nums"
                              />
                            </label>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* STOCK MOVEMENTS TAB */
              <section className="bg-surface border border-border rounded-lg p-gutter-lg">
                <h2 className="font-headline text-headline-md text-on-surface mb-gutter-md">
                  Audit Trail — Stock Movements
                </h2>
                {movements.length === 0 ? (
                  <EmptyState
                    icon="history"
                    title="No stock movements recorded"
                    description="Restocks, manual adjustments, and order deductions will appear here."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-border font-label text-label-sm text-text-secondary">
                          <th className="py-2 pr-4">Date</th>
                          <th className="py-2 pr-4">Ingredient</th>
                          <th className="py-2 pr-4">Type</th>
                          <th className="py-2 pr-4">Delta</th>
                          <th className="py-2 pr-4">New Stock</th>
                          <th className="py-2">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-body text-body-md">
                        {movements.map((mov) => (
                          <tr key={mov.id}>
                            <td className="py-2.5 pr-4 whitespace-nowrap text-text-secondary">
                              {new Date(mov.createdAt).toLocaleString('en-IN', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })}
                            </td>
                            <td className="py-2.5 pr-4 font-title text-on-surface">
                              {mov.ingredientName}
                            </td>
                            <td className="py-2.5 pr-4">{mov.type}</td>
                            <td
                              className={`py-2.5 pr-4 font-label tabular-nums ${
                                mov.delta > 0 ? 'text-success' : 'text-error'
                              }`}
                            >
                              {mov.delta > 0 ? `+${mov.delta}` : mov.delta} {mov.unit}
                            </td>
                            <td className="py-2.5 pr-4 tabular-nums">
                              {mov.newQuantity} {mov.unit}
                            </td>
                            <td className="py-2.5 text-text-secondary">{mov.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        <ConfirmDialog
          open={Boolean(pendingAdjustment)}
          title="Confirm Stock Adjustment"
          description={
            pendingAdjustment
              ? `Apply ${pendingAdjustment.type} of ${
                  pendingAdjustment.delta > 0
                    ? `+${pendingAdjustment.delta}`
                    : pendingAdjustment.delta
                } to "${pendingAdjustment.ingredientName}"? Reason: "${pendingAdjustment.reason}"`
              : ''
          }
          confirmLabel="Apply Adjustment"
          busy={submitting}
          onConfirm={() => void handleConfirmAdjustment()}
          onCancel={() => setPendingAdjustment(null)}
        />
      </main>
    </div>
  );
}
