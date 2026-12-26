import type { BackendOrder, BackendOrderStatus } from '../../types/api';
import { Icon, type IconName } from '../common/Icon';

interface TimelineStage {
  status: Extract<BackendOrderStatus, 'Received' | 'In Kitchen' | 'Out for Delivery' | 'Delivered'>;
  icon: IconName;
  description: string;
}

export const ORDER_TIMELINE_STAGES: readonly TimelineStage[] = [
  { status: 'Received', icon: 'check_circle', description: 'Order & payment confirmed' },
  { status: 'In Kitchen', icon: 'local_fire_department', description: 'Hand-stretched & stone-baked' },
  { status: 'Out for Delivery', icon: 'delivery_dining', description: 'Rider on the way' },
  { status: 'Delivered', icon: 'verified_user', description: 'Delivered hot to your door' },
];

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getStageTimestamp(order: BackendOrder, status: BackendOrderStatus): string | null {
  const match = order.statusHistory.find((entry) => entry.status === status);
  return match ? formatTimestamp(match.changedAt) : null;
}

export function statusBadgeTone(status: BackendOrderStatus): string {
  switch (status) {
    case 'Delivered':
      return 'bg-success-container text-on-success-container';
    case 'Out for Delivery':
    case 'In Kitchen':
    case 'Pending Payment':
      return 'bg-warning-container text-on-warning-container';
    case 'Received':
      return 'bg-secondary-container text-on-secondary-container';
    default:
      return 'bg-error-container text-on-error-container';
  }
}

interface OrderStatusTimelineProps {
  order: BackendOrder;
}

export function OrderStatusTimeline({ order }: OrderStatusTimelineProps) {
  const isTerminalFailure = order.status === 'Cancelled' || order.status === 'Failed';
  const isPendingPayment = order.status === 'Pending Payment';
  const currentIdx = ORDER_TIMELINE_STAGES.findIndex((s) => s.status === order.status);
  const latestHistoryEntry =
    order.statusHistory.length > 0
      ? order.statusHistory[order.statusHistory.length - 1]
      : null;

  return (
    <section
      aria-labelledby="order-tracking-heading"
      className="bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-col gap-1">
          <h2 id="order-tracking-heading" className="font-headline text-headline-md text-on-surface">
            Preparation &amp; Delivery Status
          </h2>
          <p className="font-body text-body-md text-text-secondary">
            {isTerminalFailure
              ? 'Order updates are complete.'
              : order.status === 'Delivered'
                ? 'Your order has been delivered.'
                : 'Live kitchen and delivery progress updates automatically while this order is active.'}
          </p>
        </div>
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full font-label text-label-md ${statusBadgeTone(
            order.status,
          )}`}
        >
          {order.status}
        </span>
      </div>

      {isPendingPayment && (
        <div
          role="status"
          className="p-gutter-md rounded-md bg-warning-container text-on-warning-container flex items-start gap-gutter-sm"
        >
          <Icon name="hourglass_top" size={20} className="mt-0.5" />
          <div className="flex flex-col gap-0.5">
            <span className="font-title text-title-md">Awaiting Payment Verification</span>
            <span className="font-body text-body-md">
              Kitchen preparation begins once Razorpay TEST payment is verified by the backend.
            </span>
          </div>
        </div>
      )}

      {isTerminalFailure ? (
        <div
          role="status"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container flex items-start gap-gutter-sm"
        >
          <Icon name="cancel" size={20} className="mt-0.5" />
          <div className="flex flex-col gap-0.5">
            <span className="font-title text-title-md">Order {order.status}</span>
            <span className="font-body text-body-md">
              {latestHistoryEntry?.note
                ? latestHistoryEntry.note
                : `This order is marked as ${order.status}.`}
            </span>
          </div>
        </div>
      ) : (
        <ol
          aria-label="Order progress steps"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md"
        >
          {ORDER_TIMELINE_STAGES.map((stage, idx) => {
            const isCompleted =
              !isPendingPayment &&
              (idx < currentIdx || (order.status === 'Delivered' && idx === currentIdx));
            const isCurrent = !isPendingPayment && idx === currentIdx && order.status !== 'Delivered';
            const stageStateLabel = isCompleted
              ? 'Completed'
              : isCurrent
                ? 'Current'
                : 'Upcoming';
            const stageTimestamp = getStageTimestamp(order, stage.status);

            const cardClass = isCompleted
              ? 'p-gutter-md rounded-md bg-success-container text-on-success-container border border-success/30 flex flex-col gap-gutter-xs'
              : isCurrent
                ? 'p-gutter-md rounded-md bg-warning-container text-on-warning-container border-2 border-warning ring-2 ring-warning/25 flex flex-col gap-gutter-xs'
                : 'p-gutter-md rounded-md bg-background text-on-surface-variant border border-border opacity-85 flex flex-col gap-gutter-xs';

            return (
              <li
                key={stage.status}
                aria-current={isCurrent ? 'step' : undefined}
                className={cardClass}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm uppercase tracking-wide">
                    Step {idx + 1} · {stageStateLabel}
                  </span>
                  <Icon name={stage.icon} size={20} />
                </div>
                <p className="font-title text-title-md">{stage.status}</p>
                <p className="font-body text-body-md">{stage.description}</p>
                {stageTimestamp && (
                  <p className="font-mono text-mono-md opacity-90 pt-1 border-t border-current/15">
                    {stageTimestamp}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {!isTerminalFailure && order.status !== 'Delivered' && (
        <p className="font-body text-body-md text-text-secondary">
          Estimated delivery times are not provided because live courier GPS tracking is not enabled.
        </p>
      )}

      {order.statusHistory.length > 0 && (
        <div className="pt-gutter-md border-t border-border flex flex-col gap-gutter-sm">
          <h3 className="font-title text-title-md text-on-surface">Status History</h3>
          <ol aria-label="Order status history" className="flex flex-col gap-gutter-xs">
            {order.statusHistory.map((entry, idx) => (
              <li
                key={`${entry.status}-${entry.changedAt}-${idx}`}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-1.5 px-gutter-sm rounded bg-background border border-border/60"
              >
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded font-label text-label-sm ${statusBadgeTone(
                      entry.status,
                    )}`}
                  >
                    {entry.status}
                  </span>
                  {entry.note && (
                    <span className="font-body text-body-md text-on-surface">{entry.note}</span>
                  )}
                </div>
                <time
                  dateTime={entry.changedAt}
                  className="font-mono text-mono-md text-text-secondary shrink-0"
                >
                  {formatTimestamp(entry.changedAt)}
                </time>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
