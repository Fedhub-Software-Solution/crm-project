import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import { useMemo, useState } from 'react';
import Header from '../../shared/components/Header';
import { IconSearch } from '../../shared/components/Icons';

const SETTINGS_NAV = [
  { label: 'Company Settings', to: '/settings/company' },
  { label: 'Business Address', to: '/settings/business-address' },
  { label: 'Profile Settings', to: '/settings/profile' },
];

export default function SettingsLayout() {
  const location = useLocation();
  const [search, setSearch] = useState('');

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SETTINGS_NAV;
    return SETTINGS_NAV.filter((i) => i.label.toLowerCase().includes(q));
  }, [search]);

  if (location.pathname === '/settings' || location.pathname === '/settings/') {
    return <Navigate to="/settings/company" replace />;
  }

  const active = SETTINGS_NAV.find((i) => location.pathname.startsWith(i.to));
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
