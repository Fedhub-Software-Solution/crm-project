import { Link, useNavigate } from 'react-router-dom';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../../shared/api/api';
import { fmtDate } from '../../shared/components/common';
import type { AppNotification } from '../../shared/types';

const initialsOf = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

interface NotificationsDropdownProps {
  open: boolean;
  onClose: () => void;
}

export default function NotificationsDropdown({ open, onClose }: NotificationsDropdownProps) {
  const navigate = useNavigate();
  const { data: items = [], isLoading } = useGetNotificationsQuery(
    { limit: 12 },
    { skip: !open, pollingInterval: open ? 15000 : 0 }
  );
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead, { isLoading: markingAll }] = useMarkAllNotificationsReadMutation();

  if (!open) return null;

  const openItem = async (n: AppNotification) => {
    if (!n.is_read) {
      try {
        await markRead(n.id).unwrap();
      } catch {
        // ignore
      }
    }
    onClose();
    if (n.link) navigate(n.link);
  };

  return (
    <div className="notif-dropdown">
      <div className="notif-dropdown-header">
        <strong>Notifications</strong>
        <button
          type="button"
          className="link-btn"
          disabled={markingAll || !items.some((n) => !n.is_read)}
          onClick={() => markAllRead()}
        >
          Mark all read
        </button>
      </div>

      <div className="notif-dropdown-list">
        {isLoading && <div className="empty-state">Loading…</div>}
        {!isLoading && items.length === 0 && (
          <div className="empty-state">No notifications yet.</div>
        )}
        {items.map((n) => (
          <button
            key={n.id}
            type="button"
            className={`notif-item ${n.is_read ? '' : 'is-unread'}`}
            onClick={() => openItem(n)}
          >
            <div className="avatar avatar-sm">{initialsOf(n.actor_name || undefined)}</div>
            <div className="notif-item-body">
              <div className="notif-item-title">{n.title}</div>
              {n.message && <div className="notif-item-msg">{n.message}</div>}
              <div className="notif-item-meta">{fmtDate(n.created_at)}</div>
            </div>
            {!n.is_read && <span className="notif-unread-dot" />}
          </button>
        ))}
      </div>

      <div className="notif-dropdown-footer">
        <Link to="/notifications" onClick={onClose}>
          View all notifications
        </Link>
      </div>
    </div>
  );
}
