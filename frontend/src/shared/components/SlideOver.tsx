import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './Icons';

interface SlideOverProps {
  open: boolean;
  title?: string;
  size?: 'default' | 'wide';
  onClose?: () => void;
  children?: ReactNode;
}

export default function SlideOver({ open, title, size = 'default', onClose, children }: SlideOverProps) {
  const [visible, setVisible] = useState(false);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (open) {
      setVisible(true);
      const id = requestAnimationFrame(() => {
        requestAnimationFrame(() => setEntered(true));
      });
      return () => cancelAnimationFrame(id);
    }
    setEntered(false);
    const t = setTimeout(() => setVisible(false), 300);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!visible) return null;

  return createPortal(
    <div className={`slide-over ${entered ? 'is-open' : ''}`} role="dialog" aria-modal="true" aria-label={title || 'Dialog'}>
      <button type="button" className="slide-over-backdrop" aria-label="Close" onClick={onClose} />
      <div className={`slide-over-panel${size === 'wide' ? ' is-wide' : ''}`}>
        <button type="button" className="slide-over-close" onClick={onClose} title="Close" aria-label="Close">
          <IconClose size={15} />
        </button>
        <div className="slide-over-scroll">
          {title ? <h2 className="slide-over-title">{title}</h2> : null}
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
