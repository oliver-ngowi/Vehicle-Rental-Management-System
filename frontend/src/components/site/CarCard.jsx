'use client';

import Link from 'next/link';
import { Users, Cog, Fuel, Briefcase, DoorOpen, CircleCheck, CircleX, Wrench, CarFront } from 'lucide-react';
import { money, plural } from '@/lib/format';
import { paintHex } from '@/lib/colours';

/** Spec row in the order rental sites use: seats, bags, transmission, fuel (doors if asked). */
export function Specs({ v, doors = false }) {
  return (
    <div className="s-specs">
      {v.seats && <span title="Seats"><Users /> {v.seats} seats</span>}
      {v.luggagecapacity != null && <span title="Luggage"><Briefcase /> {plural(v.luggagecapacity, 'bag')}</span>}
      {v.transmission && <span title="Transmission"><Cog /> {v.transmission}</span>}
      {v.fueltype && <span title="Fuel"><Fuel /> {v.fueltype}</span>}
      {doors && v.doors && <span title="Doors"><DoorOpen /> {v.doors} doors</span>}
    </div>
  );
}

export function ColourDot({ colour, size }) {
  return <span className="s-colour-dot" style={{ background: paintHex(colour), width: size, height: size }} aria-hidden="true" />;
}

/**
 * The car's photo (VEHICLE.ImageURL), always cropped to the same frame so
 * every card lines up. Without a photo: a plain "photo coming soon" panel.
 *   eager - load right away (use for the main photo above the fold)
 */
export function CarMedia({ v, className = '', eager = false }) {
  const alt = `${v.make || ''} ${v.model || ''}`.trim() || 'Vehicle';
  if (v.imageurl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={v.imageurl} alt={alt} className={`s-photo-img ${className}`} loading={eager ? 'eager' : 'lazy'} decoding="async" />
    );
  }
  return (
    <div className={`s-photo-empty ${className}`} role="img" aria-label={`${alt}: photo coming soon`}>
      <CarFront />
      <span>Photo coming soon</span>
    </div>
  );
}

/**
 * Showroom card, laid out like the major rental sites: photo, class, model,
 * specs, then the price and one clear action.
 *   days  - number of days searched (shows the total for the trip)
 *   query - search params to carry over to the car page (dates)
 */
export default function CarCard({ v, days, query = '' }) {
  const href = `/cars/${v.vehicleid}${query ? `?${query}` : ''}`;
  const unavailable = v.available === false;
  return (
    <article className={`s-car ${unavailable ? 'unavailable' : ''}`}>
      <Link href={href} className="s-car-link" aria-label={`${v.make} ${v.model}`} />
      <div className="s-car-media">
        <CarMedia v={v} />
        {(v.available != null || v.inworkshop) && (
          <div className="s-car-tags">
            {v.available === true && <span className="s-tag s-tag-green"><CircleCheck /> Available</span>}
            {unavailable && <span className="s-tag s-tag-red"><CircleX /> Booked for these dates</span>}
            {v.available == null && v.inworkshop && <span className="s-tag s-tag-amber"><Wrench /> In service</span>}
          </div>
        )}
      </div>
      <div className="s-car-body">
        <div className="s-car-title">
          <span className="s-car-class">{v.categoryname}</span>
          <h3>{v.make} {v.model}</h3>
          <span className="s-car-meta">
            {v.colour && <><ColourDot colour={v.colour} /> {v.colour}</>}
            {v.colour && v.manufacturingyear && ' · '}
            {v.manufacturingyear}
          </span>
        </div>
        <Specs v={v} />
        <div className="s-car-foot">
          <div className="s-price">
            <b>{money(v.dailyrate)}<small> / day</small></b>
            {days ? <span>{money(v.dailyrate * days)} total for {plural(days, 'day')}</span> : <span>Free cancellation</span>}
          </div>
          <Link href={href} className={`s-btn s-btn-sm ${unavailable ? 's-btn-ghost' : ''}`}>
            {unavailable ? 'Other dates' : 'View deal'}
          </Link>
        </div>
      </div>
    </article>
  );
}
