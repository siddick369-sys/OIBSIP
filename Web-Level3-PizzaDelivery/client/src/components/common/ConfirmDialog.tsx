import { useEffect, useRef } from 'react';
import { Icon } from './Icon';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusTimer = globalThis.setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      globalThis.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-description"
    >
      <div
        ref={dialogRef}
        className="bg-surface border border-border rounded-lg max-w-md w-full p-gutter-lg shadow-lg flex flex-col gap-gutter-md"
      >
        <div className="flex items-start gap-gutter-sm">
          <span
            className={`w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 ${
              variant === 'danger'
                ? 'bg-error-container text-on-error-container'
                : 'bg-warning-container text-on-warning-container'
            }`}
          >
            <Icon name="warning" size={20} />
          </span>
          <div className="flex flex-col gap-1">
            <h2 id="confirm-dialog-title" className="font-headline text-title-lg text-on-surface">
              {title}
            </h2>
            <p
              id="confirm-dialog-description"
              className="font-body text-body-md text-text-secondary"
            >
              {description}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-border">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-50 font-label text-label-md"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-gutter-md py-2 min-h-[44px] rounded font-label text-label-md disabled:opacity-50 ${
              variant === 'danger'
                ? 'bg-error text-on-error hover:opacity-90'
                : 'bg-primary text-on-primary hover:bg-primary-hover'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
