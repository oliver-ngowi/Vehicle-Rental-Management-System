// Paint colours for VEHICLE.Colour (a free-text name). Each name maps to a
// realistic car paint; unknown names get a stable colour from their text.
const PAINTS = {
  white: '#f3f4f6',
  'pearl white': '#f5f3ee',
  silver: '#c2c7ce',
  grey: '#6b7280',
  gray: '#6b7280',
  'dark grey': '#3f4450',
  black: '#1b1c20',
  blue: '#1f4fd1',
  'navy': '#1e2a5a',
  'light blue': '#6aa6e8',
  red: '#c3192b',
  maroon: '#6d1a28',
  green: '#2e6b48',
  'dark green': '#1f4733',
  yellow: '#f2c21b',
  orange: '#ef6c1a',
  brown: '#6b4a32',
  beige: '#d8c7a6',
  gold: '#c9a545',
  bronze: '#9a6b3c',
  purple: '#5b2a86',
};

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}
/** Mix a colour with another: amount 0..1 of `other`. */
export function mix(hex, other, amount) {
  const a = hexToRgb(hex);
  const b = hexToRgb(other);
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * amount));
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Base paint for a colour name. */
export function paintHex(name) {
  const key = String(name || '').trim().toLowerCase();
  if (PAINTS[key]) return PAINTS[key];
  if (!key) return '#8b93a1';
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 360;
  // HSL(h, 55%, 42%) -> hex
  const s = 0.55, l = 0.42;
  const k = (n) => (n + h / 30) % 12;
  const f = (n) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

/** Shades used to paint the car body: highlight, base, shadow, outline. */
export function paint(name) {
  const base = paintHex(name);
  const lum = luminance(base);
  const light = lum > 0.6;
  return {
    base,
    highlight: mix(base, '#ffffff', light ? 0.6 : 0.35),
    shade: mix(base, '#000000', light ? 0.18 : 0.38),
    deep: mix(base, '#000000', light ? 0.32 : 0.55),
    outline: light ? mix(base, '#000000', 0.35) : mix(base, '#000000', 0.5),
    isLight: light,
    // A soft glow behind the car on showroom "stages"
    glow: mix(base, light ? '#94a3b8' : '#ffffff', light ? 0.2 : 0.15),
  };
}

/** Readable text colour on top of the paint (for chips). */
export const onPaint = (name) => (luminance(paintHex(name)) > 0.45 ? '#111827' : '#ffffff');
