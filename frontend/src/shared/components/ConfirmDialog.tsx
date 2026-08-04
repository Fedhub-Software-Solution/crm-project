import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface ConfirmDialogProps {
  open: boolean;
  title?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  icon?: ReactNode;
}

function WarningIcon() {
  return (
    <div className="confirm-dialog-icon" aria-hidden>
      <svg width="52" height="52" viewBox="0 0 52 52" fill="none">
        <circle cx="26" cy="26" r="24" stroke="#f0ad4e" strokeWidth="3" />
        <path d="M26 14v16" stroke="#f0ad4e" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="26" cy="38" r="2.2" fill="#f0ad4e" />
      </svg>
    </div>
  );
}

export default function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message = 'You will not be able to recover the deleted record!',
  confirmLabel = 'Yes, Delete It!',
  cancelLabel = 'Cancel',
  loading = false,
  onConfirm,
  onCancel,
  icon,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, loading, onCancel]);

  if (!open) return null;

  return createPortal(
    <div className="confirm-dialog-overlay" role="presentation" onMouseDown={loading ? undefined : onCancel}>
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {icon ?? <WarningIcon />}
        <h3 id="confirm-dialog-title">{title}</h3>
        <p id="confirm-dialog-message">{message}</p>
        <div className="confirm-dialog-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            className="btn"
            disabled={loading}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
