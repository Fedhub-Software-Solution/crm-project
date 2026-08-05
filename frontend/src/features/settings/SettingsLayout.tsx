import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import Header from '../../shared/components/Header';
import { IconSearch } from '../../shared/components/Icons';
import { selectCurrentUser } from '../auth';
import { hasRole } from '../../shared/auth/roles';

const SETTINGS_NAV = [
  { label: 'Company Settings', to: '/settings/company', roles: ['admin', 'manager'] as const },
  { label: 'Business Address', to: '/settings/business-address', roles: ['admin', 'manager'] as const },
  { label: 'Users & Roles', to: '/settings/users', roles: ['admin'] as const },
  { label: 'Profile Settings', to: '/settings/profile', roles: ['admin', 'manager', 'employee'] as const },
];

export default function SettingsLayout() {
  const location = useLocation();
  const user = useSelector(selectCurrentUser);
  const [search, setSearch] = useState('');

  const allowedNav = useMemo(
    () => SETTINGS_NAV.filter((i) => hasRole(user?.role, ...i.roles)),
    [user?.role]
  );

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allowedNav;
    return allowedNav.filter((i) => i.label.toLowerCase().includes(q));
  }, [search, allowedNav]);

  if (location.pathname === '/settings' || location.pathname === '/settings/') {
    return <Navigate to={allowedNav[0]?.to || '/settings/profile'} replace />;
  }

  const active = SETTINGS_NAV.find((i) => location.pathname.startsWith(i.to));
  if (active && !hasRole(user?.role, ...active.roles)) {
    return <Navigate to={allowedNav[0]?.to || '/'} replace />;
  }

  const title = active?.label || 'Settings';

  return (
    <>
      <Header
        title={title}
        breadcrumb={
          title === 'Company Settings'
            ? title
            : `Settings • ${title}`
        }
      />
      <div className="page-body settings-page">
        <aside className="settings-nav">
          <div className="settings-nav-search">
            <IconSearch size={14} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
            />
          </div>
          <nav>
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `settings-nav-item${isActive ? ' active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
            {!items.length && <div className="settings-nav-empty">No matching settings</div>}
          </nav>
        </aside>
        <div className="settings-content">
          <Outlet />
        </div>
      </div>
    </>
  );
}
