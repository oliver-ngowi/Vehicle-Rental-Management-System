'use client';

// Small, dependency-free SVG charts styled by globals.css tokens.
import { useState } from 'react';

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/** Vertical bar chart. data: [{ label, value }] */
export function BarChart({ data, height = 220, format = (v) => v, highlightLast = false }) {
  const [hover, setHover] = useState(null);
  const W = 600;
  const pad = { l: 44, r: 8, t: 12, b: 26 };
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const iw = W - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const slot = iw / Math.max(data.length, 1);
  const bw = Math.min(42, slot * 0.62);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div style={{ position: 'relative' }}>
      <svg className="chart" viewBox={`0 0 ${W} ${height}`} role="img" aria-label="Bar chart">
        {ticks.map((t) => {
          const y = pad.t + ih - ih * t;
          return (
            <g key={t}>
              <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y} y2={y} />
              <text className="axis-label" x={pad.l - 8} y={y + 4} textAnchor="end">
                {format(max * t, true)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * ih;
          const x = pad.l + slot * i + (slot - bw) / 2;
          const muted = highlightLast && i !== data.length - 1;
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={pad.l + slot * i} y={pad.t} width={slot} height={ih} fill="transparent" />
              <rect className={`bar ${muted ? 'muted-bar' : ''}`} x={x} y={pad.t + ih - h} width={bw} height={Math.max(h, 1)} rx="5" />
              <text className="axis-label" x={x + bw / 2} y={height - 8} textAnchor="middle">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (
        <div
          className="chart-tooltip"
          style={{
            left: `${((pad.l + slot * hover + slot / 2) / W) * 100}%`,
            top: `${((pad.t + ih - (data[hover].value / max) * ih) / height) * 100}%`,
          }}
        >
          <span className="muted">{data[hover].tooltipLabel || data[hover].label}</span>
          <b>{format(data[hover].value)}</b>
        </div>
      )}
    </div>
  );
}

/** Area/line chart. data: [{ label, value }] */
export function AreaChart({ data, height = 220, format = (v) => v, labelEvery = 5 }) {
  const [hover, setHover] = useState(null);
  const W = 600;
  const pad = { l: 34, r: 10, t: 12, b: 26 };
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const iw = W - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const x = (i) => pad.l + (data.length <= 1 ? iw / 2 : (iw * i) / (data.length - 1));
  const y = (v) => pad.t + ih - (v / max) * ih;
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(data.length - 1)},${pad.t + ih} L${x(0)},${pad.t + ih} Z`;
  const ticks = [0, 0.5, 1];

  return (
    <div style={{ position: 'relative' }}>
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-label="Line chart"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - pad.l) / iw) * (data.length - 1));
          setHover(Math.max(0, Math.min(data.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id="areaGradient" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(max * t)} y2={y(max * t)} />
            <text className="axis-label" x={pad.l - 8} y={y(max * t) + 4} textAnchor="end">
              {format(max * t, true)}
            </text>
          </g>
        ))}
        <path className="area" d={area} />
        <path className="line" d={line} />
        {data.map((d, i) =>
          i % labelEvery === 0 || i === data.length - 1 ? (
            <text key={d.label} className="axis-label" x={x(i)} y={height - 8} textAnchor="middle">
              {d.label}
            </text>
          ) : null,
        )}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--border)" />
            <circle className="dot" cx={x(hover)} cy={y(data[hover].value)} r="4.5" />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="chart-tooltip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(data[hover].value) / height) * 100}%` }}>
          <span className="muted">{data[hover].tooltipLabel || data[hover].label}</span>
          <b>{format(data[hover].value)}</b>
        </div>
      )}
    </div>
  );
}

/** Donut chart. segments: [{ label, value, color }] */
export function Donut({ segments, size = 150, thickness = 18, center }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Donut chart">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={thickness} />
      {segments.map((s) => {
        const len = (s.value / total) * c;
        const el = (
          <circle
            key={s.label}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={thickness}
            strokeDasharray={`${Math.max(len - 2, 0)} ${c}`}
            strokeDashoffset={-offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            strokeLinecap="butt"
          >
            <title>{`${s.label}: ${s.value}`}</title>
          </circle>
        );
        offset += len;
        return el;
      })}
      {center && (
        <>
          <text x="50%" y="47%" textAnchor="middle" fontSize="24" fontWeight="700" fill="var(--foreground)">
            {center.value}
          </text>
          <text x="50%" y="62%" textAnchor="middle" fontSize="11" fill="var(--muted-foreground)">
            {center.label}
          </text>
        </>
      )}
    </svg>
  );
}
