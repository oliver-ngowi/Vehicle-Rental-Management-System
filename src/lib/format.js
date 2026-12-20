// Display helpers. Money uses NEXT_PUBLIC_CURRENCY (ISO code, default USD).
const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || 'USD';
// One fixed locale, so the server and every visitor's browser format money
// and dates identically (otherwise React reports a hydration error, e.g.
// '$0.00' on one side and 'US$0.00' on the other).
export const LOCALE = process.env.NEXT_PUBLIC_LOCALE || 'en-US';

let moneyFmt;
try {
  moneyFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 2 });
} catch {
  moneyFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'USD' });
}
const compactFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, notation: 'compact', maximumFractionDigits: 1 });
const numFmt = new Intl.NumberFormat(LOCALE);

export const money = (v) => moneyFmt.format(Number(v || 0));
export const moneyCompact = (v) => {
  try { return compactFmt.format(Number(v || 0)); } catch { return money(v); }
};
export const num = (v) => numFmt.format(Number(v || 0));
export const currencyCode = CURRENCY;

/** 'YYYY-MM-DD' -> '6 Dec 2026' without time-zone shifts */
export function date(iso, opts = {}) {
  if (!iso) return '—';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: opts.noYear ? undefined : 'numeric' });
}
export function dateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export const todayISO = () => toISO(new Date());
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return toISO(new Date(y, m - 1, d + n));
}
export function daysBetween(a, b) {
  if (!a || !b) return 0;
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}
export const plural = (n, word, pluralWord) => `${num(n)} ${Number(n) === 1 ? word : pluralWord || `${word}s`}`;
/** Only allow redirects to pages of this site (blocks //evil.com and https://...). */
export const safeNext = (n, fallback = '/account') =>
  n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : fallback;
export const initials =(first = '', last = '') => `${first[0] || ''}${last[0] || ''}`.toUpperCase();

/** Export rows (array of objects) to a CSV download */
export function downloadCSV(filename, columns, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [columns.join(','), ...rows.map((r) => columns.map((c) => esc(r[c])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
