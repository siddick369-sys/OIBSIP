import type { InventoryItem, StockStatus } from '../../types/admin';
import { Icon } from '../common/Icon';

interface AdminInventorySectionProps {
  items: InventoryItem[];
  onAdjustQuantity: (id: string, delta: number) => void;
}

export function getStockStatus(item: InventoryItem): StockStatus {
  if (item.quantity <= 0) return 'Out of Stock';
  if (item.quantity < item.threshold) return 'Low Stock';
  return 'In Stock';
}

export function AdminInventorySection({ items, onAdjustQuantity }: AdminInventorySectionProps) {
  return (
    <section id="inventory" className="flex flex-col gap-gutter-md min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <h2 className="font-headline text-headline-md text-on-background">Ingredient Inventory</h2>
        <span className="font-label text-label-md text-on-surface-variant">
          Sample local state (API sync in Phase P5)
        </span>
      </div>

      <div className="bg-surface border border-border rounded-md overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-variant border-b border-border">
            <tr>
              <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                Ingredient
              </th>
              <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                Quantity
              </th>
              <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                Threshold
              </th>
              <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                Stock Status
              </th>
              <th scope="col" className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                Adjust
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => {
              const status = getStockStatus(item);
              return (
                <tr key={item.id}>
                  <td className="px-gutter-md py-3.5 font-body text-body-md font-bold text-on-surface">
                    {item.ingredient}
                  </td>
                  <td className="px-gutter-md py-3.5 font-body text-body-md text-on-surface tabular-nums whitespace-nowrap">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="px-gutter-md py-3.5 font-body text-body-md text-text-secondary tabular-nums whitespace-nowrap">
                    {item.threshold} {item.unit}
                  </td>
                  <td className="px-gutter-md py-3.5 whitespace-nowrap">
                    {status === 'In Stock' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                        <Icon name="check_circle" size={14} />
                        <span>In Stock</span>
                      </span>
                    ) : status === 'Low Stock' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                        <Icon name="warning" size={14} />
                        <span>Low Stock</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-sm">
                        <Icon name="cancel" size={14} />
                        <span>Out of Stock</span>
                      </span>
                    )}
                  </td>
                  <td className="px-gutter-md py-3.5 whitespace-nowrap">
                    <div className="inline-flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.ingredient}`}
                        onClick={() => onAdjustQuantity(item.id, -1)}
                        className="w-8 h-8 rounded border border-border bg-surface hover:bg-surface-variant font-label text-label-md"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        aria-label={`Increase ${item.ingredient}`}
                        onClick={() => onAdjustQuantity(item.id, 1)}
                        className="w-8 h-8 rounded border border-border bg-surface hover:bg-surface-variant font-label text-label-md"
                      >
                        +
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
