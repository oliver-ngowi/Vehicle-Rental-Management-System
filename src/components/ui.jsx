'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { X, LoaderCircle, TriangleAlert, Inbox, ChevronLeft, ArrowUpRight, ArrowDownRight } from 'lucide-react';

/* ---------- Status badges (colours follow the meaning of each status) ---------- */
const STATUS_COLOURS = {
  // VEHICLE.VehicleStatus
  Available: 'green', Rented: 'blue', Maintenance: 'amber', Inactive: 'gray',
  // BOOKING.BookingStatus
  Pending: 'amber', Confirmed: 'blue', Cancelled: 'gray', Completed: 'green',
  // RENTAL.RentalStatus
  Active: 'violet', Overdue: 'red',
  // PAYMENT.PaymentStatus
  Paid: 'green', Failed: 'red', Refunded: 'violet',
  // MAINTENANCE.MaintenanceStatus
  'In Progress': 'blue',
  // Licence
  Valid: 'green', Expiring: 'amber', Expired: 'red', Missing: 'red',
  // RENTAL.ReturnCondition
  Good: 'green', Damaged: 'red', 'Needs Inspection': 'amber',
};

export function StatusBadge({ status, label, className = '' }) {
  if (!status) return <span className="muted">—</span>;
  const colour = STATUS_COLOURS[status] || 'gray';
  return <span className={`badge badge-${colour} ${className}`}>{label || status}</span>;
}

/** Booking badge that also reflects the rental state (Active / Overdue). */
export function BookingStatus({ b }) {
  if (b.isoverdue) return <StatusBadge status="Overdue" />;
  if (b.rentalstatus === 'Active') return <StatusBadge status="Active" label="On rent" />;
  return <StatusBadge status={b.bookingstatus} />;
}

export function Plate({ children }) {
  return <span className="plate">{children}</span>;
}

/* ---------- Layout ---------- */
export function PageHeader({ title, description, actions, back }) {
  return (
    <div>
      {back && (
        <Link href={back.href} className="back-link">
          <ChevronLeft /> {back.label}
        </Link>
      )}
      <div className="page-header">
        <div>
          <h1 className="page-title">{title}</h1>
          {description && <p className="page-desc">{description}</p>}
        </div>
        {actions && <div className="row-wrap">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ title, description, actions, children, className = '', flush, footer }) {
  return (
    <section className={`card ${flush ? 'card-flush' : ''} ${className}`}>
      {(title || actions) && (
        <div className="card-header">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {description && <p className="card-desc">{description}</p>}
          </div>
          {actions && <div className="row-wrap">{actions}</div>}
        </div>
      )}
      <div className="card-body" style={flush && title ? { paddingTop: 14 } : undefined}>
        {children}
      </div>
      {footer && <div className="card-footer">{footer}</div>}
    </section>
  );
}

export function StatCard({ label, value, icon: Icon, sub, trend, href, tone }) {
  return (
    <div className="card stat">
      <div className="stat-top">
        <span>{label}</span>
        {Icon && (
          <span className="stat-icon" style={tone ? { background: `var(--${tone}-soft)`, color: `var(--${tone})` } : undefined}>
            <Icon />
          </span>
        )}
      </div>
      <div className="stat-value">{value}</div>
      {(sub || trend !== undefined) && (
        <div className="stat-sub">
          {trend !== undefined && trend !== null && (
            <span className={`trend ${trend >= 0 ? 'trend-up' : 'trend-down'}`}>
              {trend >= 0 ? <ArrowUpRight /> : <ArrowDownRight />}
              {Math.abs(trend)}%
            </span>
          )}
          {sub}
        </div>
      )}
      {href && <Link href={href} className="stat-link" aria-label={label} />}
    </div>
  );
}

/** A row of key numbers, e.g. number of days / number of vehicles / total */
export function Figures({ items }) {
  return (
    <div className="figures">
      {items.map((f) => (
        <div key={f.label} className={`figure ${f.highlight ? 'highlight' : ''}`}>
          <div className="figure-label">
            {f.icon && <f.icon />}
            {f.label}
          </div>
          <div className="figure-value">
            {f.value}
            {f.unit && <small>{f.unit}</small>}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Feedback ---------- */
export function Loading({ label = 'Loading…' }) {
  return (
    <div className="loading-center">
      <div className="row">
        <LoaderCircle className="spin" size={18} /> {label}
      </div>
    </div>
  );
}

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="stack-sm" style={{ padding: 16 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton" style={{ height: 36 }} />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={20} />
      </div>
      {title && <div className="empty-title">{title}</div>}
      {children && <div className="small">{children}</div>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="alert alert-red" role="alert">
      <TriangleAlert />
      <div className="grow">
        <strong>Could not load data.</strong> {error.message}
      </div>
      {onRetry && (
        <button className="btn btn-outline btn-sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Alert({ tone = 'blue', icon: Icon = TriangleAlert, children }) {
  return (
    <div className={`alert alert-${tone}`}>
      <Icon />
      <div className="grow">{children}</div>
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, description, children, footer, size }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${size === 'lg' ? 'modal-lg' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{title}</h2>
            {description && <p className="modal-desc">{description}</p>}
          </div>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel = 'Confirm', tone = 'danger', busy }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Keep it
          </button>
          <button className={`btn btn-${tone}`} onClick={onConfirm} disabled={busy}>
            {busy && <LoaderCircle className="spin" />} {confirmLabel}
          </button>
        </>
      }
    >
      <div className="muted">{children}</div>
    </Modal>
  );
}

/* ---------- Form controls ---------- */
export function Field({ label, hint, children, className = '', required }) {
  return (
    <label className={`field ${className}`}>
      {label && (
        <span className="label">
          {label}
          {required && <span className="text-red"> *</span>}
        </span>
      )}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function Segmented({ options, value, onChange, full }) {
  return (
    <div className={`segmented ${full ? 'full' : ''}`} role="radiogroup">
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value;
        const l = typeof o === 'string' ? o : o.label;
        return (
          <button type="button" key={v} role="radio" aria-checked={value === v} className={value === v ? 'active' : ''} onClick={() => onChange(v)}>
            {l}
          </button>
        );
      })}
    </div>
  );
}

export const FUEL_LEVELS = ['Empty', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8', 'Full'];

/** Fuel gauge in eighths, the way rental check-out sheets record it. */
export function FuelPicker({ value, onChange }) {
  const idx = FUEL_LEVELS.indexOf(value);
  return (
    <div>
      <div className="fuel-picker" role="radiogroup" aria-label="Fuel level">
        {FUEL_LEVELS.map((f, i) => (
          <button
            type="button"
            key={f}
            role="radio"
            aria-checked={value === f}
            title={f}
            className={`${i <= idx && idx > 0 ? 'on' : ''} ${value === f ? 'current' : ''}`}
            onClick={() => onChange(f)}
          >
            {f === 'Empty' ? 'E' : f === 'Full' ? 'F' : f}
          </button>
        ))}
      </div>
      <div className="hint" style={{ marginTop: 6 }}>
        Selected: <b>{value || '—'}</b>
      </div>
    </div>
  );
}

export function Spinner() {
  return <LoaderCircle className="spin" />;
}
