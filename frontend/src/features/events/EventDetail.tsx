import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  useDeleteEventMutation,
  useGetEventQuery,
  useUpdateEventMutation,
} from '../../shared/api/api';
import { Avatar } from '../../shared/components/common';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import { IconCheck, IconClose, IconDots } from '../../shared/components/Icons';
import type { CrmEvent, CrmEventInput } from '../../shared/types';

interface EventDetailProps {
  id: number;
  onClose: () => void;
  onEdit: (id: number) => void;
  onDeleted?: () => void;
  onStatusChanged?: (status: string) => void;
}

type StatusModal = { status: 'Completed' | 'Cancelled' } | null;

function fmtDateTime(iso?: string | null) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = d
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toLowerCase();
  return `${date} - ${time}`;
}

function dash(value?: string | null) {
  const v = (value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return v || '--';
}

function toInput(ev: CrmEvent, status: string, statusNote: string | null): CrmEventInput {
  return {
    name: ev.name,
    label_color: ev.label_color,
    location: ev.location || '',
    description: ev.description || '',
    starts_at: ev.starts_at,
    ends_at: ev.ends_at,
    department_id: ev.department_id ?? null,
    employee_id: ev.employee_id as number,
    client_id: ev.client_id as number,
    host_id: ev.host_id ?? null,
    status,
    status_note: statusNote,
    send_reminder: Boolean(ev.send_reminder),
    event_link: ev.event_link || '',
    file_name: ev.file_name ?? null,
    file_url: ev.file_url ?? null,
    is_recurring: Boolean(ev.is_recurring),
  };
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="event-detail-row">
      <div className="event-detail-label">{label}</div>
      <div className="event-detail-value">{children}</div>
    </div>
  );
}

export default function EventDetail({
  id,
  onClose,
  onEdit,
  onDeleted,
  onStatusChanged,
}: EventDetailProps) {
  const { data: event, isLoading, isError } = useGetEventQuery(id);
  const [updateEvent, { isLoading: updating }] = useUpdateEventMutation();
  const [deleteEvent] = useDeleteEventMutation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusModal, setStatusModal] = useState<StatusModal>(null);
  const [statusNote, setStatusNote] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menuOpen]);

  useEffect(() => {
    if (!statusModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !updating) setStatusModal(null);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [statusModal, updating]);

  const openStatusModal = (status: 'Completed' | 'Cancelled') => {
    setStatusNote('');
    setStatusModal({ status });
  };

  const saveStatusNote = async () => {
    if (!event || !statusModal) return;
    try {
      await updateEvent({
        id: event.id,
        ...toInput(event, statusModal.status, statusNote.trim() || null),
      }).unwrap();
      setStatusModal(null);
      setStatusNote('');
      onStatusChanged?.(statusModal.status);
    } catch {
      window.alert(`Failed to mark event as ${statusModal.status.toLowerCase()}.`);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteEvent(id).unwrap();
      setDeleteOpen(false);
      onDeleted?.();
      onClose();
    } catch {
      window.alert('Failed to delete event.');
    } finally {
      setDeleting(false);
    }
  };

  if (isLoading) {
    return <div className="page-loading" style={{ padding: 8 }}>Loading event…</div>;
  }
  if (isError || !event) {
    return <div className="page-loading" style={{ padding: 8 }}>Event not found.</div>;
  }

  const status = String(event.status || 'Pending');
  const statusKey = status.toLowerCase();
  const isPending = statusKey === 'pending';
  const clientLabel = event.client_company || event.client_name;
  const hasHtmlDescription = Boolean(event.description?.includes('<'));
  const descriptionText = dash(event.description);
  const whereText = (event.location || '').trim();
  const modalTitle =
    statusModal?.status === 'Completed' ? 'Event Complete Note' : 'Event Cancel Note';

  return (
    <>
      <div className="form-card slide-over-detail-card">
        <div className="form-section-title">Event Details</div>
        <div className="form-body event-detail">
          <h2 className="event-detail-name">{event.name}</h2>

          <div className="event-detail-actions">
            <div className="event-detail-actions-left">
              {isPending ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary event-detail-btn"
                    disabled={updating}
                    onClick={() => openStatusModal('Completed')}
                  >
                    <IconCheck size={15} /> Mark Complete
                  </button>
                  <button
                    type="button"
                    className="btn event-detail-btn"
                    disabled={updating}
                    onClick={() => openStatusModal('Cancelled')}
                  >
                    <IconClose size={14} /> Mark Cancel
                  </button>
                </>
              ) : (
                <span className={`events-status events-status-${statusKey} event-detail-status-pill`}>
                  {status}
                </span>
              )}
            </div>

            <div className="event-detail-menu" ref={menuRef}>
              <button
                type="button"
                className="event-detail-dots"
                aria-label="More actions"
                onClick={() => setMenuOpen((o) => !o)}
              >
                <IconDots size={18} />
              </button>
              {menuOpen && (
                <div className="event-detail-dropdown">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(event.id);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      setMenuOpen(false);
                      setDeleteOpen(true);
                    }}
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="event-detail-list">
            <DetailRow label="Event Name">{event.name}</DetailRow>

            <DetailRow label="Attendees Employee">
              {event.employee_name ? (
                <div className="event-attendee-stack" title={event.employee_name}>
                  <Avatar name={event.employee_name} url={event.employee_avatar} sm />
                </div>
              ) : (
                '--'
              )}
            </DetailRow>

            <DetailRow label="Attendees Clients">
              {clientLabel ? (
                <div className="event-attendee-stack" title={clientLabel}>
                  <Avatar name={clientLabel} url={event.client_avatar} sm />
                </div>
              ) : (
                '--'
              )}
            </DetailRow>

            <DetailRow label="Host">{dash(event.host_name)}</DetailRow>

            <DetailRow label="Description">
              {descriptionText !== '--' ? (
                hasHtmlDescription ? (
                  <div
                    className="event-detail-html"
                    dangerouslySetInnerHTML={{ __html: event.description || '' }}
                  />
                ) : (
                  <span className="event-detail-pre">{descriptionText}</span>
                )
              ) : (
                '--'
              )}
            </DetailRow>

            <DetailRow label="Where">
              {whereText ? <span className="event-detail-pre">{whereText}</span> : '--'}
            </DetailRow>

            <DetailRow label="Start On">{fmtDateTime(event.starts_at)}</DetailRow>
            <DetailRow label="End On">{fmtDateTime(event.ends_at)}</DetailRow>

            <DetailRow label="Status">
              <span className={`events-status events-status-${statusKey}`}>{status}</span>
            </DetailRow>

            {(event.status_note || '').trim() ? (
              <DetailRow label="Status Note">{event.status_note}</DetailRow>
            ) : null}

            <DetailRow label="Event Link">
              {event.event_link ? (
                <a href={event.event_link} target="_blank" rel="noreferrer" className="cell-link">
                  {event.event_link}
                </a>
              ) : (
                ''
              )}
            </DetailRow>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete event"
        message={`Delete “${event.name}”?`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => { if (!deleting) setDeleteOpen(false); }}
      />

      {statusModal &&
        createPortal(
          <div className="event-note-modal-backdrop" role="presentation">
            <button
              type="button"
              className="event-note-modal-scrim"
              aria-label="Close"
              disabled={updating}
              onClick={() => setStatusModal(null)}
            />
            <div
              className="event-note-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="event-note-modal-title"
            >
              <div className="event-note-modal-header">
                <h3 id="event-note-modal-title">{modalTitle}</h3>
                <button
                  type="button"
                  className="event-note-modal-close"
                  aria-label="Close"
                  disabled={updating}
                  onClick={() => setStatusModal(null)}
                >
                  <IconClose size={16} />
                </button>
              </div>
              <div className="event-note-modal-body">
                <label className="form-label" htmlFor="event-status-note">Note</label>
                <textarea
                  id="event-status-note"
                  className="form-control event-note-textarea"
                  rows={5}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="event-note-modal-footer">
                <button
                  type="button"
                  className="link-cancel"
                  disabled={updating}
                  onClick={() => setStatusModal(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={updating}
                  onClick={() => void saveStatusNote()}
                >
                  <IconCheck size={16} /> {updating ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
