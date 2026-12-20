'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, todayISO, LOCALE } from '@/lib/format';

const DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** Set of 'YYYY-MM-DD' days on which the car is taken. Ranges are [start, end). */
export function busyDays(ranges = []) {
  const set = new Set();
  for (const r of ranges) {
    for (let d = r.startdate; d < r.enddate; d = addDays(d, 1)) set.add(d);
  }
  return set;
}

/** True when no day in [from, to) is taken. */
export function rangeIsFree(busy, from, to) {
  if (!from || !to) return false;
  for (let d = from; d < to; d = addDays(d, 1)) if (busy.has(d)) return false;
  return true;
}

/**
 * Two-click range picker: first click = pickup, second = return.
 * The return day itself may be a busy day's start (same-day turnaround).
 */
export default function AvailabilityCalendar({ busy, from, to, onChange }) {
  const today = todayISO();
  const [month, setMonth] = useState(() => (from || today).slice(0, 7));
  const [y, m] = month.split('-').map(Number);

  const cells = useMemo(() => {
    const first = new Date(y, m - 1, 1);
    const lead = (first.getDay() + 6) % 7; // Monday first
    const count = new Date(y, m, 0).getDate();
    const out = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= count; d++) out.push(`${month}-${String(d).padStart(2, '0')}`);
    return out;
  }, [y, m, month]);

  const shift = (n) => {
    const d = new Date(y, m - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const canGoBack = month > today.slice(0, 7);

  function pick(day) {
    // Choosing the return day
    if (from && !to && day > from) {
      if (rangeIsFree(busy, from, day)) onChange(from, day);
      else if (!busy.has(day)) onChange(day, null); // start again from this day
      return;
    }
    if (busy.has(day)) return;
    onChange(day, null);
  }

  const label = new Date(y, m - 1, 1).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
  return (
    <div>
      <div className="s-cal-nav">
        <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => shift(-1)} disabled={!canGoBack} aria-label="Previous month"><ChevronLeft /></button>
        <b>{label}</b>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => shift(1)} aria-label="Next month"><ChevronRight /></button>
      </div>
      <div className="s-cal">
        {DOW.map((d) => <div key={d} className="s-cal-head">{d}</div>)}
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} className="s-cal-empty" />;
          const past = day < today;
          const isBusy = busy.has(day);
          const inRange = from && to && day > from && day < to;
          const edge = day === from || day === to;
          // While choosing a return date, a busy day can still be the return day
          const returnable = from && !to && day > from && rangeIsFree(busy, from, day);
          const disabled = past || (isBusy && !returnable);
          return (
            <button
              type="button"
              key={day}
              disabled={disabled}
              onClick={() => pick(day)}
              className={`s-cal-day ${past ? 'past' : ''} ${isBusy && !past ? 'busy' : ''} ${inRange ? 'sel' : ''} ${edge ? 'edge' : ''} ${day === today ? 'today' : ''}`}
              aria-label={`${day}${isBusy ? ' (booked)' : ''}`}
              aria-pressed={edge}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="s-cal-legend">
        <span><i style={{ background: 'var(--s-grad)' }} />Your dates</span>
        <span><i style={{ background: 'var(--red-soft)', border: '1px solid var(--red-border)' }} />Booked</span>
        <span><i style={{ background: 'var(--muted-2)', border: '1px solid var(--border)' }} />Free</span>
      </div>
    </div>
  );
}
