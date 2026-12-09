'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ArrowRight, CarFront, KeyRound, Flag, Wallet, IdCard, TriangleAlert, Plus } from 'lucide-react';
import AccountShell, { TripBadge } from '@/components/site/AccountShell';
import { CarMedia } from '@/components/site/CarCard';
import { Segmented, EmptyState, SkeletonRows } from '@/components/ui';
import { useCustomerApi } from '@/lib/useApi';
import { useCustomer } from '@/lib/providers';
import { money, date, plural } from '@/lib/format';
import { paintHex } from '@/lib/colours';

const TABS = [
  { value: 'upcoming', label: 'Upcoming & active' },
  { value: 'past', label: 'Past' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
];
const isLive = (b) => ['Pending', 'Confirmed'].includes(b.bookingstatus) || b.rentalstatus === 'Active';

function Overview() {
  const { customer } = useCustomer();
  const me = useCustomerApi('/customer/me');
  const list = useCustomerApi('/customer/bookings');
  const [tab, setTab] = useState('upcoming');
  const bookings = useMemo(() => list.data || [], [list.data]);
  const shown = bookings.filter((b) =>
    tab === 'all' ? true : tab === 'upcoming' ? isLive(b) : tab === 'cancelled' ? b.bookingstatus === 'Cancelled' : b.bookingstatus === 'Completed',
  );
  const s = me.data?.stats;
  const profile = me.data?.customer;
  const next = bookings.find((b) => isLive(b));

  return (
    <>
      <div className="s-welcome">
        <div>
          <h1>Hi, {customer.firstname}</h1>
          <p>{next ? `Your next trip: ${next.make} ${next.model} on ${date(next.pickupdate)}.` : 'No trips planned yet. Where to next?'}</p>
        </div>
        <Link href="/cars" className="s-btn s-btn-light"><Plus /> New booking</Link>
      </div>

      {profile && profile.licensestatus !== 'Valid' && (
        <div className={`alert ${profile.licensestatus === 'Expiring' ? 'alert-amber' : 'alert-red'}`}>
          <IdCard />
          <div className="grow">
            {profile.licensestatus === 'Missing' && <>Add your driving licence before you book a car.</>}
            {profile.licensestatus === 'Expired' && <>Your driving licence has expired. Update it to book again.</>}
            {profile.licensestatus === 'Expiring' && <>Your driving licence expires on {date(profile.expirydate)}. Bookings must end before that date.</>}
          </div>
          <Link href="/account/profile" className="btn btn-outline btn-sm">Update licence</Link>
        </div>
      )}

      <div className="s-mini-stats" style={{ marginTop: 0 }}>
        <div className="s-mini-stat"><span><CalendarDays /> Upcoming</span><b>{s ? s.upcoming : '—'}</b></div>
        <div className="s-mini-stat"><span><KeyRound /> On the road</span><b>{s ? s.onrent : '—'}</b></div>
        <div className="s-mini-stat"><span><Flag /> Days driven</span><b>{s ? s.daysrented : '—'}</b></div>
        <div className="s-mini-stat"><span><Wallet /> To pay</span><b className={s?.balancedue > 0 ? 'text-amber' : ''}>{s ? money(s.balancedue) : '—'}</b></div>
      </div>

      <div className="between" style={{ flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em' }}>My bookings</h2>
        <Segmented options={TABS} value={tab} onChange={setTab} />
      </div>

      {list.error && <div className="alert alert-red"><TriangleAlert /><div>{list.error.message}</div></div>}
      {list.loading && !list.data ? <SkeletonRows rows={3} /> : shown.length === 0 ? (
        <div style={{ border: '1px dashed var(--border)', borderRadius: 18 }}>
          <EmptyState icon={CarFront} title={tab === 'upcoming' ? 'No upcoming trips' : 'Nothing here yet'}
            action={<Link href="/cars" className="s-btn s-btn-sm">Find a car <ArrowRight /></Link>}>
            Bookings you make online appear here.
          </EmptyState>
        </div>
      ) : (
        <div className="s-trips">
          {shown.map((b) => (
            <Link key={b.bookingid} href={`/account/bookings/${b.bookingid}`} className="s-trip" style={{ '--paint': paintHex(b.colour) }}>
              <div className="s-trip-media"><CarMedia v={b} /></div>
              <div style={{ minWidth: 0 }}>
                <div className="row-wrap" style={{ gap: 8 }}>
                  <h3>{b.make} {b.model}</h3>
                  <TripBadge b={b} />
                </div>
                <div className="s-trip-dates">
                  <CalendarDays /> {date(b.pickupdate)} → {date(b.expectedreturndate)} · {plural(b.planneddays, 'day')}
                </div>
                <div className="muted small" style={{ marginTop: 2 }}>Booking #{b.bookingid} · {b.bookingchannel === 'Online' ? 'booked online' : 'booked at the desk'}</div>
              </div>
              <div className="s-trip-right">
                <b>{money(b.totalamount)}</b>
                {b.bookingstatus !== 'Cancelled' && b.balancedue > 0 && <span className="badge badge-amber">{money(b.balancedue)} to pay</span>}
                {b.bookingstatus !== 'Cancelled' && b.balancedue <= 0 && b.totalamount > 0 && <span className="badge badge-green">Paid</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

export default function AccountPage() {
  return (
    <AccountShell>
      <Overview />
    </AccountShell>
  );
}
