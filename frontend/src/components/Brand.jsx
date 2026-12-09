import Link from 'next/link';
import { CarFront } from 'lucide-react';

export default function Brand({ href = '/', sub = 'Management System' }) {
  return (
    <Link href={href} className="row" style={{ gap: 10 }}>
      <span className="brand-mark">
        <CarFront />
      </span>
      <span className="brand-name">
        Vehicle Rental
        <small>{sub}</small>
      </span>
    </Link>
  );
}
