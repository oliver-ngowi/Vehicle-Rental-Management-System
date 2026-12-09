'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, CalendarRange, ClipboardList, KeyRound, Wallet, CarFront, Wrench, Tags, Users, UserCog,
  ShieldCheck, ChartColumn, Menu, ChevronRight, LogOut, Plus, Lock, ChevronDown, Sparkles,
} from 'lucide-react';
import Brand from './Brand';
import ThemeToggle from './ThemeToggle';
import { Loading } from './ui';
import { useAuth, useCustomer } from '@/lib/providers';
import { useApi } from '@/lib/useApi';
import { initials } from '@/lib/format';

const NAV = [
  {
    label: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, exact: true },
      { href: '/dashboard/availability', label: 'Availability', icon: CalendarRange, perm: 'availability' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { href: '/dashboard/bookings', label: 'Bookings', icon: ClipboardList, perm: 'viewBookings' },
      { href: '/dashboard/rentals', label: 'Rentals', icon: KeyRound, perm: 'viewRentals', badge: 'overdue' },
      { href: '/dashboard/payments', label: 'Payments', icon: Wallet, perm: 'viewPayments' },
    ],
  },
  {
    label: 'Fleet',
    items: [
      { href: '/dashboard/vehicles', label: 'Vehicles', icon: CarFront, perm: 'viewVehicles' },
      { href: '/dashboard/maintenance', label: 'Maintenance', icon: Wrench, perm: 'viewMaintenance' },
      { href: '/dashboard/categories', label: 'Categories', icon: Tags },
      { href: '/dashboard/extras', label: 'Extras & protection', icon: Sparkles },
    ],
  },
  {
    label: 'People',
    items: [
      { href: '/dashboard/customers', label: 'Customers', icon: Users, perm: 'viewCustomers' },
      { href: '/dashboard/employees', label: 'Employees', icon: UserCog, perm: 'manageEmployees' },
      { href: '/dashboard/roles', label: 'Staff roles', icon: ShieldCheck, perm: 'manageEmployees' },
    ],
  },
  {
    label: 'Insights',
    items: [{ href: '/dashboard/reports', label: 'Reports', icon: ChartColumn, perm: 'viewReports' }],
  },
];

const TITLES = {
  dashboard: 'Dashboard', availability: 'Availability', bookings: 'Bookings', new: 'New booking', rentals: 'Rentals',
  payments: 'Payments', vehicles: 'Vehicles', maintenance: 'Maintenance', categories: 'Categories', customers: 'Customers',
  employees: 'Employees', roles: 'Staff roles', reports: 'Reports', account: 'My account', extras: 'Extras & protection',
};

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="btn btn-ghost" style={{ paddingLeft: 6 }} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        <span className="avatar" style={{ width: 28, height: 28, fontSize: 11 }}>
          {initials(user.firstName, user.lastName)}
        </span>
        <span className="hide-mobile">{user.firstName}</span>
        <ChevronDown />
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-label">
            <div className="strong" style={{ color: 'var(--foreground)' }}>
              {user.firstName} {user.lastName}
            </div>
            {user.email} · {user.role}
          </div>
          <Link href="/dashboard/account" className="menu-item" onClick={() => setOpen(false)}>
            <Lock /> Change password
          </Link>
          <button className="menu-item" onClick={onLogout}>
            <LogOut /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppShell({ children }) {
  const { user, ready, logout, can } = useAuth();
  const { customer, ready: customerReady } = useCustomer();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { data: dash } = useApi(user ? '/dashboard' : null, { _: pathname.split('/')[2] || 'home' });

  // Role-based guard: only staff accounts open the dashboard. A signed-in
  // customer is sent to their own dashboard; anyone else signs in first.
  useEffect(() => {
    if (!ready || !customerReady || user) return;
    if (customer) router.replace('/account');
    else router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, customerReady, user, customer, pathname, router]);
  useEffect(() => setOpen(false), [pathname]);

  if (!ready || !user) return <Loading label="Checking your session…" />;

  const segments = pathname.split('/').filter(Boolean).slice(1);
  const crumbs = segments.map((s) => TITLES[s] || (/^\d+$/.test(s) ? `#${s}` : s));
  const badges = { overdue: dash?.kpi?.overdue };

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <Brand href="/dashboard" />
        </div>
        <nav className="sidebar-nav">
          {NAV.map((group) => {
            const items = group.items.filter((i) => !i.perm || can(i.perm));
            if (!items.length) return null;
            return (
              <div className="nav-group" key={group.label}>
                <div className="nav-group-label">{group.label}</div>
                {items.map((item) => {
                  const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
                  const count = item.badge && badges[item.badge];
                  return (
                    <Link key={item.href} href={item.href} className={`nav-link ${active ? 'active' : ''}`}>
                      <item.icon />
                      {item.label}
                      {count > 0 && <span className="nav-count" title="Overdue returns">{count}</span>}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="user-chip">
            <span className="avatar">{initials(user.firstName, user.lastName)}</span>
            <div className="grow">
              <div className="name">
                {user.firstName} {user.lastName}
              </div>
              <div className="role">{user.role}</div>
            </div>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={logout} title="Sign out" aria-label="Sign out">
              <LogOut />
            </button>
          </div>
        </div>
      </aside>
      <div className={`sidebar-overlay ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost btn-icon menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu />
          </button>
          <div className="crumbs grow">
            <Link href="/dashboard">Home</Link>
            {crumbs.map((c, i) => (
              <span key={i} className="row" style={{ gap: 6 }}>
                <ChevronRight />
                {i === crumbs.length - 1 ? <b>{c}</b> : <span>{c}</span>}
              </span>
            ))}
          </div>
          {can('editBookings') && (
            <Link href="/dashboard/bookings/new" className="btn btn-sm hide-mobile">
              <Plus /> New booking
            </Link>
          )}
          <ThemeToggle />
          <UserMenu user={user} onLogout={logout} />
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}

/** Wrap a page that only some roles may open. */
export function RequirePermission({ perm, children }) {
  const { can } = useAuth();
  if (!can(perm)) {
    return (
      <div className="page">
        <div className="card">
          <div className="empty">
            <div className="empty-icon">
              <Lock size={20} />
            </div>
            <div className="empty-title">You don&apos;t have access to this page</div>
            <div className="small">Your role does not include this area. Ask an administrator if you need it.</div>
            <Link href="/dashboard" className="btn btn-outline btn-sm">
              Back to dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }
  return children;
}
