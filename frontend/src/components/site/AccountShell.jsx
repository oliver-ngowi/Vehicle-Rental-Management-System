'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutGrid, UserRound, CarFront, LogOut } from 'lucide-react';
import { Loading, StatusBadge } from '@/components/ui';
import { useAuth, useCustomer } from '@/lib/providers';

/** Friendly status for customers (derived from booking + rental state). */
export function tripStatus(b) {
  if (b.isoverdue) return { label: 'Overdue', tone: 'Overdue' };
  if (b.rentalstatus === 'Active') return { label: 'On the road', tone: 'Active' };
  if (b.bookingstatus === 'Pending') return { label: 'Awaiting confirmation', tone: 'Pending' };
  if (b.bookingstatus === 'Confirmed') return { label: 'Confirmed', tone: 'Confirmed' };
  if (b.bookingstatus === 'Completed') return { label: 'Completed', tone: 'Completed' };
  return { label: 'Cancelled', tone: 'Cancelled' };
}
export function TripBadge({ b }) {
  const s = tripStatus(b);
  return <StatusBadge status={s.tone} label={s.label} />;
}

const NAV = [
  { href: '/account', label: 'My bookings', icon: LayoutGrid, exact: true },
  { href: '/account/profile', label: 'Profile & licence', icon: UserRound },
  { href: '/cars', label: 'Book a car', icon: CarFront },
];

/** Wraps every signed-in account page; sends visitors to sign in first. */
export default function AccountShell({ children }) {
  const { customer, ready, signOut } = useCustomer();
  const { user: staff, ready: staffReady } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const leaving = useRef(false); // signing out: go home, not to the sign-in page

  // Role-based guard: only customer accounts open this dashboard. Signed-in
  // staff/administrators go back to the staff dashboard; anyone else signs in.
  useEffect(() => {
    if (!ready || !staffReady || customer || leaving.current) return;
    if (staff) router.replace('/dashboard');
    else router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, staffReady, customer, staff, pathname, router]);

  if (!ready || !customer) return <div className="s-container"><Loading label="Opening your account…" /></div>;

  return (
    <div className="s-container" style={{ paddingTop: 30 }}>
      <div className="s-account">
        <nav className="s-account-nav" aria-label="Account">
          {NAV.map((n) => {
            const active = n.exact ? pathname === n.href : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} className={active ? 'active' : ''}>
                <n.icon /> {n.label}
              </Link>
            );
          })}
          <hr />
          <button type="button" onClick={() => { leaving.current = true; router.push('/'); signOut(); }}>
            <LogOut /> Sign out
          </button>
        </nav>
        <div className="stack" style={{ gap: 20, minWidth: 0 }}>{children}</div>
      </div>
    </div>
  );
}
