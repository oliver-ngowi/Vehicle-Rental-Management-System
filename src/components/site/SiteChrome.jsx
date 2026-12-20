'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, UserRound, ArrowRight, Phone, Wallet, MapPin, ShieldCheck } from 'lucide-react';
import Brand from '@/components/Brand';
import ThemeToggle from '@/components/ThemeToggle';
import { useAuth, useCustomer } from '@/lib/providers';
import { initials } from '@/lib/format';

const LINKS = [
  { href: '/', label: 'Home', exact: true },
  { href: '/cars', label: 'Browse cars' },
  { href: '/#categories', label: 'Categories' },
  { href: '/#extras', label: 'Extras' },
  { href: '/#faq', label: 'FAQ' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { customer, ready } = useCustomer();
  const { user: staff } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const onDark = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  const isActive = (l) => (l.exact ? pathname === l.href : !l.href.includes('#') && pathname.startsWith(l.href));

  return (
    <header className={`s-header ${onDark ? 'on-dark' : 'solid'} ${scrolled || open ? 'scrolled' : ''}`}>
      <div className="s-container s-header-inner">
        <Brand sub="Car hire, made easy" />
        <nav className="s-nav" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={`s-navlink ${isActive(l) ? 'active' : ''}`}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="s-header-actions">
          <ThemeToggle />
          {ready && customer ? (
            <Link href="/account" className="s-account-chip">
              <span className="avatar">{initials(customer.firstname, customer.lastname)}</span>
              <span className="s-hide-sm">My account</span>
            </Link>
          ) : staff ? (
            <Link href="/dashboard" className="s-account-chip">
              <span className="avatar">{initials(staff.firstName, staff.lastName)}</span>
              <span className="s-hide-sm">{staff.role === 'Administrator' ? 'Admin dashboard' : 'Staff dashboard'}</span>
            </Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost s-hide-sm">
                <UserRound /> Sign in
              </Link>
              <Link href="/cars" className="s-btn s-btn-sm s-hide-sm">
                Book a car <ArrowRight />
              </Link>
            </>
          )}
          <button className="btn btn-ghost btn-icon s-menu-btn" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      <nav className={`s-mobile-nav ${open ? 'open' : ''}`} aria-label="Mobile">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href}>
            {l.label}
          </Link>
        ))}
        {customer && <Link href="/account">My account</Link>}
        {!customer && staff && <Link href="/dashboard">Dashboard</Link>}
        {!customer && !staff && <Link href="/login">Sign in</Link>}
        {!customer && !staff && <Link href="/account/register">Create an account</Link>}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="s-footer">
      <div className="s-container">
        <div className="s-footer-grid">
          <div className="stack-sm" style={{ gap: 14 }}>
            <Brand sub="Car hire, made easy" />
            <p className="muted" style={{ maxWidth: 320, fontSize: 14, lineHeight: 1.6 }}>
              Well-kept cars, SUVs, vans and pickups at clear daily prices. Book online in minutes and pick up at our
              rental desk.
            </p>
          </div>
          <div>
            <h4>Rent</h4>
            <ul>
              <li><Link href="/cars">All cars</Link></li>
              <li><Link href="/#categories">Categories</Link></li>
              <li><Link href="/#extras">Extras & protection</Link></li>
              <li><Link href="/#how">How it works</Link></li>
            </ul>
          </div>
          <div>
            <h4>Account</h4>
            <ul>
              <li><Link href="/account">My bookings</Link></li>
              <li><Link href="/account/profile">Profile & licence</Link></li>
              <li><Link href="/account/register">Create an account</Link></li>
              <li><Link href="/#faq">Help & FAQ</Link></li>
            </ul>
          </div>
          <div>
            <h4>Rental desk</h4>
            <ul>
              <li className="row"><MapPin size={15} /> Pick up and return at the desk</li>
              <li className="row"><Phone size={15} /> Call us to change your dates</li>
              <li className="row"><Wallet size={15} /> Card, mobile money, bank or cash</li>
              <li><Link href="/login" className="row"><ShieldCheck size={15} /> Staff sign in</Link></li>
            </ul>
          </div>
        </div>
        <div className="s-footer-bottom">
          <span suppressHydrationWarning>© {new Date().getFullYear()} Vehicle Rental</span>
          <span>Prices are per day. Extras and the full total are shown before you book. <Link href="/photo-credits" style={{ textDecoration: 'underline' }}>Photo credits</Link></span>
        </div>
      </div>
    </footer>
  );
}
