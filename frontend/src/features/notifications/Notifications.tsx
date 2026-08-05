import Header from '../../shared/components/Header';
import {
  useDeleteNotificationMutation,
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../../shared/api/api';
import { fmtDate } from '../../shared/components/common';
import { useNavigate } from 'react-router-dom';
import type { AppNotification } from '../../shared/types';

const initialsOf = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { data: items = [], isLoading } = useGetNotificationsQuery(
    { limit: 100 },
    { pollingInterval: 20000 }
  );
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead, { isLoading: markingAll }] = useMarkAllNotificationsReadMutation();
  const [remove] = useDeleteNotificationMutation();

  const unread = items.filter((n) => !n.is_read).length;

  const openItem = async (n: AppNotification) => {
    if (!n.is_read) {
      try {
        await markRead(n.id).unwrap();
      } catch {
        // ignore
      }
    }
    if (n.link) navigate(n.link);
  };

  return (
    <>
      <Header title="Notifications" breadcrumb="Notifications" />
      <div className="page-body">
        <div className="toolbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="breadcrumb" style={{ margin: 0 }}>{unread} unread</span>
          </div>
          <div>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={markingAll || unread === 0}
              onClick={() => markAllRead()}
            >
              Mark all as read
            </button>
          </div>
        </div>

        <div className="notif-page-list card">
          {isLoading && <div className="empty-state">Loading notifications…</div>}
          {!isLoading && items.length === 0 && (
            <div className="empty-state">You have no notifications yet.</div>
          )}
          {items.map((n) => (
            <div key={n.id} className={`notif-page-row ${n.is_read ? '' : 'is-unread'}`}>
              <button type="button" className="notif-page-main" onClick={() => openItem(n)}>
                <div className="avatar">{initialsOf(n.actor_name || undefined)}</div>
                <div className="notif-item-body">
                  <div className="notif-item-title">{n.title}</div>
                  {n.message && <div className="notif-item-msg">{n.message}</div>}
                  <div className="notif-item-meta">
                    {n.actor_name ? `${n.actor_name} · ` : ''}
                    {fmtDate(n.created_at)}
                    {n.type ? ` · ${n.type.replace(/_/g, ' ')}` : ''}
                  </div>
                </div>
                {!n.is_read && <span className="notif-unread-dot" />}
              </button>
              <div className="notif-page-actions">
                {!n.is_read && (
                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => markRead(n.id)}>
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    if (window.confirm('Delete this notification?')) remove(n.id);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
