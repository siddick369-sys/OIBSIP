import type { OrderRecord, OrderStatus } from '../../types/order';
import { formatInr } from '../../utils/currency';
import { Icon, type IconName } from '../common/Icon';

interface OrderTimelineProps {
  order: OrderRecord;
}

const STAGES: { status: OrderStatus; icon: IconName; subtitle: (order: OrderRecord) => string }[] = [
  { status: 'Received', icon: 'check_circle', subtitle: (o) => `Confirmed at ${o.receivedAt}` },
  { status: 'In Kitchen', icon: 'local_fire_department', subtitle: () => 'Stone-baking your sourdough' },
  { status: 'Out for Delivery', icon: 'delivery_dining', subtitle: (o) => `Estimated ${o.estimatedDelivery}` },
];

export function OrderTimeline({ order }: OrderTimelineProps) {
  const currentIndex = STAGES.findIndex((s) => s.status === order.status);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
      <div className="lg:col-span-8 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-border pb-gutter-md">
          <div>
            <span className="font-mono text-mono-md text-text-secondary">
              Order {order.id} (Demo)
            </span>
            <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Order Status Timeline
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-md">
            <Icon name="skillet" size={16} />
            <span>{order.status}</span>
          </span>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          {STAGES.map((stage, idx) => {
            const isDone = idx < currentIndex;
            const isCurrent = idx === currentIndex;
            const cardClass = isDone
              ? 'p-gutter-md rounded-md bg-success-container text-on-success-container border border-success/30 flex flex-col gap-gutter-xs'
              : isCurrent
                ? 'p-gutter-md rounded-md bg-warning-container text-on-warning-container border-2 border-warning flex flex-col gap-gutter-xs'
                : 'p-gutter-md rounded-md bg-background text-on-surface-variant border border-border flex flex-col gap-gutter-xs';

            return (
              <li key={stage.status} className={cardClass}>
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm">
                    Step {idx + 1}
                    {isCurrent ? ' (Current)' : ''}
                  </span>
                  <Icon name={stage.icon} size={20} />
                </div>
                <p className="font-title text-title-md">{stage.status}</p>
                <p className="font-body text-body-md">{stage.subtitle(order)}</p>
              </li>
            );
          })}
        </ol>
      </div>

      <aside className="lg:col-span-4 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <h3 className="font-headline text-headline-md text-on-surface">Order Details</h3>
        <dl className="flex flex-col gap-gutter-xs text-body-md">
          <div className="flex justify-between">
            <dt className="text-text-secondary">Order ID</dt>
            <dd className="font-mono text-mono-md">{order.id}</dd>
          </div>
          <div className="flex justify-between gap-gutter-sm">
            <dt className="text-text-secondary">Payment</dt>
            <dd className="font-bold text-text-secondary text-right">{order.paymentLabel}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-text-secondary">Total</dt>
            <dd className="font-bold tabular-nums">{formatInr(order.totalInr)}</dd>
          </div>
        </dl>
      </aside>
    </section>
  );
}
