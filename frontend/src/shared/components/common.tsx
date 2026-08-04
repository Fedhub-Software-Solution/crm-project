import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconDots, IconEye, IconEdit, IconUserPlus, IconTrash, IconThumbsUp, IconSignature, IconLink, IconCopy, IconDownload, IconBoard, IconFile, IconMail, IconPlus, IconCheck, IconClose } from './Icons';

export const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

interface AvatarProps {
  name?: string;
  url?: string | null;
  sm?: boolean;
}

export function Avatar({ name, url, sm }: AvatarProps) {
  if (url) return <img className={`avatar ${sm ? 'avatar-sm' : ''}`} src={url} alt={name} />;
  return <div className={`avatar ${sm ? 'avatar-sm' : ''}`}>{initials(name)}</div>;
}

interface StatusBadgeProps {
  status?: string | null;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const active = String(status).toLowerCase() === 'active';
  return (
    <span className={`badge ${active ? 'badge-active' : 'badge-inactive'}`}>
      <span className="badge-dot" style={{ background: 'currentColor' }} />
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

interface StagePillProps {
  name?: string | null;
  color?: string | null;
}

export function StagePill({ name, color }: StagePillProps) {
  return (
    <span className="stage-pill">
      <span className="badge-dot" style={{ background: color || '#facc15' }} />
      {name || '--'}
    </span>
  );
}

interface RowActionsProps {
  onView?: () => void;
  onEdit?: () => void;
  onChangeToClient?: () => void;
  onDelete?: () => void;
  onAddFollowUp?: () => void;
  onCompanySignature?: () => void;
  onPublicLink?: () => void;
  onCopy?: () => void;
  onDownload?: () => void;
  onDuplicate?: () => void;
  onSend?: () => void;
  onMarkAsSent?: () => void;
  onCreateInvoice?: () => void;
  onCreateDuplicate?: () => void;
  onCopyPublicLink?: () => void;
  onViewPublicLink?: () => void;
  onCancelEstimate?: () => void;
  onViewPdf?: () => void;
  onUpload?: () => void;
  onAddShippingAddress?: () => void;
  onCopyPaymentLink?: () => void;
  onViewPaymentPage?: () => void;
  onGanttChart?: () => void;
  onPublicGanttChart?: () => void;
  onPublicTaskBoard?: () => void;
  onPin?: () => void;
  onArchive?: () => void;
  pinLabel?: string;
  copyLabel?: string;
  variant?: 'default' | 'estimate' | 'invoice' | 'payment';
}

interface MenuPos {
  top: number;
  left: number;
  openUp: boolean;
}

export function RowActions({
  onView,
  onEdit,
  onChangeToClient,
  onDelete,
  onAddFollowUp,
  onCompanySignature,
  onPublicLink,
  onCopy,
  onDownload,
  onDuplicate,
  onSend,
  onMarkAsSent,
  onCreateInvoice,
  onCreateDuplicate,
  onCopyPublicLink,
  onViewPublicLink,
  onCancelEstimate,
  onViewPdf,
  onUpload,
  onAddShippingAddress,
  onCopyPaymentLink,
  onViewPaymentPage,
  onGanttChart,
  onPublicGanttChart,
  onPublicTaskBoard,
  onPin,
  onArchive,
  pinLabel = 'Pin Project',
  copyLabel = 'Copy Contract',
  variant = 'default',
}: RowActionsProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos>({ top: 0, left: 0, openUp: false });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;

    const place = () => {
      const rect = btnRef.current!.getBoundingClientRect();
      const menuH = menuRef.current?.offsetHeight || 180;
      const menuW = menuRef.current?.offsetWidth || 180;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < menuH + 8 && rect.top > menuH + 8;
      const top = openUp ? rect.top - menuH - 4 : rect.bottom + 4;
      const left = Math.min(Math.max(8, rect.right - menuW), window.innerWidth - menuW - 8);
      setPos({ top, left, openUp });
    };

    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const item = (label: string, onClick: () => void, icon: ReactNode, danger = false) => (
    <button
      type="button"
      className={danger ? 'danger' : undefined}
      onClick={() => { setOpen(false); onClick(); }}
    >
      <span className="actions-menu-icon">{icon}</span>
      {label}
    </button>
  );

  return (
    <div className="row-actions">
      <button
        type="button"
        className="actions-btn"
        ref={btnRef}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <IconDots size={16} />
      </button>
      {open &&
        createPortal(
          <div
            className="actions-menu actions-menu-portal"
            ref={menuRef}
            role="menu"
            style={{ top: pos.top, left: pos.left }}
          >
            {variant === 'estimate' ? (
              <>
                {onView && item('View', onView, <IconEye size={15} />)}
                {onCopyPublicLink && item('Copy Public Link', onCopyPublicLink, <IconCopy size={15} />)}
                {onViewPublicLink && item('View Public Link', onViewPublicLink, <IconLink size={15} />)}
                {onDownload && item('Download', onDownload, <IconDownload size={15} />)}
                {onEdit && item('Edit', onEdit, <IconEdit size={15} />)}
                {onSend && item('Send', onSend, <IconMail size={15} />)}
                {onDelete && item('Delete', onDelete, <IconTrash size={15} />, true)}
                {onCreateInvoice && item('Create Invoice', onCreateInvoice, <IconPlus size={15} />)}
                {onCancelEstimate && item('Cancel Estimate', onCancelEstimate, <IconClose size={15} />)}
                {onCreateDuplicate && item('Create Duplicate', onCreateDuplicate, <IconCopy size={15} />)}
              </>
            ) : variant === 'invoice' ? (
              <>
                {onView && item('View', onView, <IconEye size={15} />)}
                {onDownload && item('Download', onDownload, <IconDownload size={15} />)}
                {onViewPdf && item('View PDF', onViewPdf, <IconFile size={15} />)}
                {onSend && item('Send', onSend, <IconMail size={15} />)}
                {onUpload && item('Upload', onUpload, <IconFile size={15} />)}
                {onAddShippingAddress && item('Add Shipping Address', onAddShippingAddress, <IconEdit size={15} />)}
                {onCopyPaymentLink && item('Copy Payment Link', onCopyPaymentLink, <IconCopy size={15} />)}
                {onViewPaymentPage && item('View Payment Page', onViewPaymentPage, <IconLink size={15} />)}
                {onCreateDuplicate && item('Create Duplicate', onCreateDuplicate, <IconCopy size={15} />)}
                {onEdit && item('Edit', onEdit, <IconEdit size={15} />)}
                {onDelete && item('Delete', onDelete, <IconTrash size={15} />, true)}
              </>
            ) : variant === 'payment' ? (
              <>
                {onView && item('View', onView, <IconEye size={15} />)}
                {onEdit && item('Edit', onEdit, <IconEdit size={15} />)}
                {onDelete && item('Delete', onDelete, <IconTrash size={15} />, true)}
              </>
            ) : (
              <>
                {onView && item('View', onView, <IconEye size={15} />)}
                {onDownload && item('Download', onDownload, <IconDownload size={15} />)}
                {onEdit && item('Edit', onEdit, <IconEdit size={15} />)}
                {onSend && item('Send', onSend, <IconMail size={15} />)}
                {onMarkAsSent && item('Mark as Sent', onMarkAsSent, <IconCheck size={15} />)}
                {onCreateInvoice && item('Create Invoice', onCreateInvoice, <IconPlus size={15} />)}
                {onCompanySignature && item('Company Signature', onCompanySignature, <IconSignature size={15} />)}
                {onPublicLink && item('Public Link', onPublicLink, <IconLink size={15} />)}
                {onCopy && item(copyLabel, onCopy, <IconCopy size={15} />)}
                {onDuplicate && item('Duplicate', onDuplicate, <IconCopy size={15} />)}
                {onGanttChart && item('Gantt Chart', onGanttChart, <IconBoard size={15} />)}
                {onPublicGanttChart && item('Public Gantt Chart', onPublicGanttChart, <IconLink size={15} />)}
                {onPublicTaskBoard && item('Public Task Board', onPublicTaskBoard, <IconBoard size={15} />)}
                {onPin && item(pinLabel, onPin, <IconThumbsUp size={15} />)}
                {onArchive && item('Archive', onArchive, <IconFile size={15} />)}
                {onDelete && item('Delete', onDelete, <IconTrash size={15} />, true)}
                {onCreateDuplicate && item('Create Duplicate', onCreateDuplicate, <IconCopy size={15} />)}
                {onChangeToClient && item('Change To Client', onChangeToClient, <IconUserPlus size={15} />)}
                {onAddFollowUp && item('Add Follow Up', onAddFollowUp, <IconThumbsUp size={15} />)}
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

export const money = (v: number | string | null | undefined, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(v || 0));

export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-GB').replace(/\//g, '-') : '--');

export const fmtRelative = (d?: string | null) => {
  if (!d) return '--';
  const then = new Date(d).getTime();
  const now = Date.now();
  const sec = Math.max(0, Math.floor((now - then) / 1000));
  if (sec < 60) return `${sec} second${sec === 1 ? '' : 's'} ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hour${hr === 1 ? '' : 's'} ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} day${day === 1 ? '' : 's'} ago`;
  return fmtDate(d);
};
