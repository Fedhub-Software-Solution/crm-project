import { useState, useRef, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { IconBell, IconStickyNote } from './Icons';
import {
  api,
  useGetNotificationUnreadCountQuery,
  useLogoutMutation,
} from '../api/api';
import { clearCredentials, selectCurrentUser } from '../../features/auth';
import { StickyNotesPanel } from '../../features/sticky-notes';
import { NotificationsDropdown } from '../../features/notifications';

const initialsOf = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'U';

interface HeaderProps {
  title?: string;
  breadcrumb?: string;
}

export default function Header({ title, breadcrumb }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const notifWrapRef = useRef<HTMLDivElement>(null);
  const user = useSelector(selectCurrentUser);
  const [logout] = useLogoutMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { data: unread } = useGetNotificationUnreadCountQuery(undefined, {
    pollingInterval: 15000,
  });
  const unreadCount = unread?.count ?? 0;

  useEffect(() => {
    if (!notifOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (notifWrapRef.current && !notifWrapRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [notifOpen]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleLogout = async () => {
    setMenuOpen(false);
    try {
      await logout().unwrap();
    } catch {
      // Token might already be expired; local logout still proceeds.
    }
    dispatch(clearCredentials());
    dispatch(api.util.resetApiState());
    navigate('/login', { replace: true });
  };

  return (
    <>
      <header className="header">
        <div className="header-title">
          <h1>{title}</h1>
          {breadcrumb && (
            <div className="breadcrumb">
              <b>Home</b> • {breadcrumb}
            </div>
          )}
        </div>
        <div className="header-spacer" />
        <div className="header-icons">
          <button
            className={`icon-btn ${notesOpen ? 'is-active' : ''}`}
            title="Sticky Notes"
            onClick={() => {
              setNotifOpen(false);
              setNotesOpen(true);
            }}
          >
            <IconStickyNote />
          </button>

          <div className="notif-bell-wrap" ref={notifWrapRef}>
            <button
              className={`icon-btn ${notifOpen ? 'is-active' : ''}`}
              title="Notifications"
              onClick={() => {
                setNotesOpen(false);
                setNotifOpen((v) => !v);
              }}
            >
              <IconBell />
              {unreadCount > 0 && (
                <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </button>
            <NotificationsDropdown open={notifOpen} onClose={() => setNotifOpen(false)} />
          </div>

          <div className="user-menu" ref={menuRef}>
            <button
              className="user-menu-trigger"
              onClick={() => setMenuOpen((v) => !v)}
              title={user?.name || 'Account'}
            >
              <div className="avatar avatar-sm">{initialsOf(user?.name)}</div>
            </button>

            {menuOpen && (
              <div className="user-menu-dropdown">
                <div className="user-menu-info">
                  <div className="user-menu-name">{user?.name}</div>
                  <div className="user-menu-email">{user?.email}</div>
                  {user?.role && <span className="user-menu-role">{user.role}</span>}
                </div>
                <button className="user-menu-logout" onClick={handleLogout}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  Log Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <StickyNotesPanel open={notesOpen} onClose={() => setNotesOpen(false)} />
    </>
  );
}
