import { Icon } from './Icon';

interface DemoBannerProps {
  message?: string;
}

export function DemoBanner({
  message = 'DEMO MODE — Local demonstration data only. Backend API & database persistence will be connected in Phases P3–P6.',
}: DemoBannerProps) {
  return (
    <div
      role="status"
      className="bg-secondary-container text-on-secondary-container border border-border rounded px-gutter-md py-2 flex items-center gap-gutter-sm font-body text-body-md"
    >
      <Icon name="science" size={16} />
      <span>{message}</span>
    </div>
  );
}
