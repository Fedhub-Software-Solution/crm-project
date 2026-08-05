import { useMemo, useState, type ComponentType } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '../../features/auth';
import { canAccessPath, normalizeRole } from '../auth/roles';
import {
  IconDashboard, IconCalendar, IconLeads, IconClients, IconEvents, IconWork, IconFinance,
  IconReports, IconSettings, type IconProps,
} from './Icons';

interface NavChild {
  label: string;
  to: string;
}

interface NavItem {
  label: string;
  icon: ComponentType<IconProps>;
  to?: string;
  children?: NavChild[];
}

const NAV: NavItem[] = [
  { label: 'Dashboard', icon: IconDashboard, to: '/' },
  { label: 'My Calendar', icon: IconCalendar, to: '/calendar' },
  {
    label: 'Leads', icon: IconLeads,
    children: [
      { label: 'Lead Contact', to: '/leads' },
      { label: 'Deals', to: '/deals' },
    ],
  },
  { label: 'Clients', icon: IconClients, to: '/clients' },
  {
    label: 'Work', icon: IconWork,
    children: [
      { label: 'Contracts', to: '/work/contracts' },
      { label: 'Projects', to: '/work/projects' },
      { label: 'Tasks', to: '/work/tasks' },
    ],
  },
  {
    label: 'Finance', icon: IconFinance,
    children: [
      { label: 'Proposal', to: '/finance/proposals' },
      { label: 'Estimates', to: '/finance/estimates' },
      { label: 'Invoices', to: '/finance/invoices' },
      { label: 'Payments', to: '/finance/payments' },
      { label: 'Credit Note', to: '/finance/credit-notes' },
      { label: 'Expenses', to: '/finance/expenses' },
      { label: 'Bank Account', to: '/finance/bank-accounts' },
    ],
  },
  { label: 'Events', icon: IconEvents, to: '/events' },
  {
    label: 'Reports', icon: IconReports,
    children: [
      { label: 'Task Report', to: '/reports/tasks' },
      { label: 'Finance Report', to: '/reports/finance' },
      { label: 'Deal Report', to: '/reports/deals' },
      { label: 'Expense Report', to: '/reports/expenses' },
    ],
  },
  { label: 'Settings', icon: IconSettings, to: '/settings' },
];

function filterNav(items: NavItem[], role: string | undefined): NavItem[] {
  const r = normalizeRole(role);
  return items
    .map((item) => {
      if (item.children) {
        const children = item.children.filter((c) => canAccessPath(r, c.to));
        // Settings always visible (profile at minimum)
        if (item.to === '/settings' || item.label === 'Settings') return item;
        if (!children.length) return null;
        return { ...item, children };
      }
      if (!item.to) return item;
      if (item.label === 'Settings') return item;
      return canAccessPath(r, item.to) ? item : null;
    })
    .filter(Boolean) as NavItem[];
}

function NavGroup({ item }: { item: NavItem }) {
  const location = useLocation();
  const childActive = Boolean(item.children?.some((c) => location.pathname.startsWith(c.to)));
  const [open, setOpen] = useState(childActive);
  const Icon = item.icon;

  return (
    <div>
      <button
        type="button"
        className={`nav-item ${childActive ? 'active' : ''}`}
        onClick={() => setOpen((o) => !o)}
        style={{ width: '100%', border: 'none', background: 'transparent', textAlign: 'left' }}
      >
        <Icon className="nav-icon" />
        <span>{item.label}</span>
        <span className={`nav-caret ${open ? 'open' : ''}`}>›</span>
      </button>
      {open && (
        <div className="nav-sub">
          {item.children?.map((c) => (
            <NavLink key={c.to} to={c.to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <span>{c.label}</span>
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Sidebar() {
  const user = useSelector(selectCurrentUser);
  const items = useMemo(() => filterNav(NAV, user?.role), [user?.role]);

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-logo">F</div>
        <div>
          <div className="brand-name">FedHub CRM</div>
          <div className="brand-status">{user?.name || 'Online'}</div>
        </div>
      </div>
      <nav className="sidebar-nav">
        {items.map((item) =>
          item.children ? (
            <NavGroup key={item.label} item={item} />
          ) : (
            <NavLink
              key={item.label}
              to={item.to as string}
              end={item.to === '/'}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <item.icon className="nav-icon" />
              <span>{item.label}</span>
            </NavLink>
          )
        )}
      </nav>
    </aside>
  );
}
