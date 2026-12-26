import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Icon, type IconName } from '../components/common/Icon';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastMessage, 'id'> & { durationMs?: number }) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<ToastVariant, { container: string; icon: IconName }> = {
  success: {
    container: 'bg-success-container text-on-success-container border-success/30',
    icon: 'check_circle',
  },
  error: {
    container: 'bg-error-container text-on-error-container border-error/30',
    icon: 'error',
  },
  warning: {
    container: 'bg-warning-container text-on-warning-container border-warning/30',
    icon: 'warning',
  },
  info: {
    container: 'bg-secondary-container text-on-secondary-container border-border',
    icon: 'notifications',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({
      title,
      description,
      variant,
      durationMs = 4500,
    }: Omit<ToastMessage, 'id'> & { durationMs?: number }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      if (durationMs > 0) {
        globalThis.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
      }
    },
    [dismissToast],
  );

  const value = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="fixed bottom-gutter-md right-gutter-md z-50 flex flex-col gap-gutter-sm max-w-sm w-[calc(100%-2rem)] pointer-events-none"
      >
        {toasts.map((toast) => {
          const style = VARIANT_STYLES[toast.variant];
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto rounded-md border p-gutter-md shadow-md flex items-start gap-gutter-sm transition-all duration-surface-enter ${style.container}`}
            >
              <Icon name={style.icon} size={18} className="mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-title text-title-md">{toast.title}</p>
                {toast.description && (
                  <p className="font-body text-body-md opacity-90">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                className="inline-flex items-center justify-center w-7 h-7 rounded hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
