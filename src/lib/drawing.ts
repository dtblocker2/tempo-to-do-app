/**
 * Geometry and dynamics helpers for the diary drawing canvas.
 * Strokes are smoothed with quadratic curves and given a variable width from
 * pointer velocity and pressure, so slow strokes are thick and fast strokes are thin.
 */

export interface StrokePoint {
  x: number;
  y: number;
  /** Event timestamp in milliseconds. */
  t: number;
  /** Pointer pressure from 0 to 1 (0.5 for a mouse). */
  pressure: number;
}

export type Pt = [number, number];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Resample a raw pointer polyline into a smooth curve with roughly `spacing` px between samples. */
export function smoothStroke(raw: StrokePoint[], spacing = 2): StrokePoint[] {
  if (raw.length === 0) return [];
  if (raw.length === 1) return [raw[0]];
  const out: StrokePoint[] = [raw[0]];
  const mid = (a: StrokePoint, b: StrokePoint): StrokePoint => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    t: (a.t + b.t) / 2,
    pressure: (a.pressure + b.pressure) / 2,
  });
  let from = raw[0];
  for (let i = 1; i < raw.length; i++) {
    const control = raw[i];
    const to = i === raw.length - 1 ? control : mid(control, raw[i + 1]);
    const approx =
      Math.hypot(control.x - from.x, control.y - from.y) +
      Math.hypot(to.x - control.x, to.y - control.y);
    const steps = Math.max(1, Math.round(approx / spacing));
    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      const inv = 1 - u;
      out.push({
        x: inv * inv * from.x + 2 * inv * u * control.x + u * u * to.x,
        y: inv * inv * from.y + 2 * inv * u * control.y + u * u * to.y,
        t: from.t + (to.t - from.t) * u,
        pressure: from.pressure + (to.pressure - from.pressure) * u,
      });
    }
    from = to;
  }
  return out;
}

export interface WidthOptions {
  baseWidth: number;
  /** Overall dynamics amount from 0 (constant width) to 1 (full velocity response). */
  velocity: number;
  /** Taper amount for stroke ends, 0 to 1. */
  taper?: number;
  /** Smallest width factor allowed. */
  minFactor?: number;
}

/**
 * Width for every smoothed sample. Slow movement gives a wide stroke, fast movement
 * gives a thin stroke. Pen pressure scales the width further, and both ends taper in.
 */
export function computeWidths(samples: StrokePoint[], opts: WidthOptions): number[] {
  const n = samples.length;
  if (n === 0) return [];
  const { baseWidth, velocity } = opts;
  const taperShare = opts.taper ?? 1;
  const minFactor = opts.minFactor ?? 0.24;

  const speeds = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - 1)];
    const b = samples[Math.min(n - 1, i + 1)];
    const dt = Math.max(1, b.t - a.t);
    speeds[i] = Math.hypot(b.x - a.x, b.y - a.y) / dt;
  }
  // Smooth the speed along the stroke so the width changes gradually.
  const smooth = new Array<number>(n).fill(0);
  let ema = speeds[0] ?? 0;
  for (let i = 0; i < n; i++) {
    ema = ema * 0.78 + speeds[i] * 0.22;
    smooth[i] = ema;
  }
  ema = smooth[n - 1];
  for (let i = n - 1; i >= 0; i--) {
    ema = ema * 0.78 + smooth[i] * 0.22;
    smooth[i] = ema;
  }

  const arc = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) {
    arc[i] = arc[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y);
  }
  const total = arc[n - 1] ?? 0;
  const taperLen = Math.min(26, total * 0.3) * taperShare;

  const widths = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const v = 1 - Math.exp(-smooth[i] / 1.7);
    let factor = 1.12 - velocity * 0.9 * v;
    const p = samples[i].pressure;
    const pressureFactor = p > 0 ? 0.6 + 0.8 * p : 1;
    factor *= pressureFactor;
    if (taperLen > 0.5) {
      const edge = Math.min(arc[i], total - arc[i]);
      const t = clamp(edge / taperLen, 0, 1);
      const taperFactor = 0.28 + 0.72 * Math.sqrt(t);
      factor *= 1 + (taperFactor - 1) * taperShare;
    }
    widths[i] = Math.max(0.35, baseWidth * clamp(factor, minFactor, 1.8));
  }
  return widths;
}

/** Outline a variable-width stroke as one closed polygon with round end caps. */
export function outlinePolygon(samples: StrokePoint[], widths: number[]): Pt[] {
  const n = samples.length;
  if (n === 0) return [];
  if (n === 1) {
    const r = Math.max(0.25, widths[0] / 2);
    const out: Pt[] = [];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      out.push([samples[0].x + Math.cos(a) * r, samples[0].y + Math.sin(a) * r]);
    }
    return out;
  }
  const left: Pt[] = new Array(n);
  const right: Pt[] = new Array(n);
  const angles: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - 1)];
    const b = samples[Math.min(n - 1, i + 1)];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    angles[i] = ang;
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    const r = Math.max(0.25, widths[i] / 2);
    left[i] = [samples[i].x + nx * r, samples[i].y + ny * r];
    right[i] = [samples[i].x - nx * r, samples[i].y - ny * r];
  }
  const poly: Pt[] = [];
  for (let i = 0; i < n; i++) poly.push(left[i]);
  const endP = samples[n - 1];
  const endR = Math.max(0.25, widths[n - 1] / 2);
  for (let k = 1; k < 9; k++) {
    const ang = angles[n - 1] + Math.PI / 2 - Math.PI * (k / 9);
    poly.push([endP.x + Math.cos(ang) * endR, endP.y + Math.sin(ang) * endR]);
  }
  for (let i = n - 1; i >= 0; i--) poly.push(right[i]);
  const startP = samples[0];
  const startR = Math.max(0.25, widths[0] / 2);
  for (let k = 1; k < 9; k++) {
    const ang = angles[0] - Math.PI / 2 - Math.PI * (k / 9);
    poly.push([startP.x + Math.cos(ang) * startR, startP.y + Math.sin(ang) * startR]);
  }
  return poly;
}
