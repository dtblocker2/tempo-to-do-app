import type {
  CanvasBrush,
  CanvasImageObject,
  CanvasObject,
  CanvasPaper,
  CanvasPoint,
  CanvasShapeKind,
  CanvasShapeObject,
  CanvasStroke,
  CanvasTextObject,
  DiaryCanvasDoc,
  DiaryCanvasLayer,
} from '../types';
import { computeWidths, outlinePolygon, smoothStroke, type StrokePoint } from './drawing';

export const PAPER_OPTIONS: { id: CanvasPaper; label: string }[] = [
  { id: 'bamboo', label: 'Bamboo paper' },
  { id: 'cream', label: 'Cream' },
  { id: 'white', label: 'White' },
  { id: 'lined', label: 'Lined' },
  { id: 'grid', label: 'Grid' },
  { id: 'dots', label: 'Dots' },
  { id: 'dark', label: 'Dark' },
];

export const PAGE_PRESETS: { id: string; label: string; width: number; height: number }[] = [
  { id: 'a4', label: 'A4 portrait', width: 794, height: 1123 },
  { id: 'a4l', label: 'A4 landscape', width: 1123, height: 794 },
  { id: 'letter', label: 'Letter', width: 816, height: 1056 },
  { id: 'square', label: 'Square', width: 900, height: 900 },
  { id: 'wide', label: 'Wide', width: 1280, height: 800 },
  { id: 'tall', label: 'Tall', width: 800, height: 1400 },
];

export const BRUSH_OPTIONS: { id: CanvasBrush; label: string; hint: string }[] = [
  { id: 'pen', label: 'Pen', hint: 'Smooth ink line that thins when you move fast' },
  { id: 'pencil', label: 'Pencil', hint: 'Thin grainy line' },
  { id: 'crayon', label: 'Crayon', hint: 'Waxy textured stroke' },
  { id: 'watercolor', label: 'Water colour', hint: 'Soft wet wash' },
  { id: 'charcoal', label: 'Charcoal', hint: 'Dark dusty stroke' },
  { id: 'highlighter', label: 'Highlighter', hint: 'Wide translucent marker' },
  { id: 'eraser', label: 'Eraser', hint: 'Remove whole marks you touch' },
];

export const SHAPE_OPTIONS: { id: CanvasShapeKind; label: string }[] = [
  { id: 'line', label: 'Line' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'roundRect', label: 'Rounded rectangle' },
  { id: 'ellipse', label: 'Circle / oval' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'rightTriangle', label: 'Right triangle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'pentagon', label: 'Pentagon' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'octagon', label: 'Octagon' },
  { id: 'star', label: 'Star' },
  { id: 'heart', label: 'Heart' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'plus', label: 'Plus' },
  { id: 'bubble', label: 'Speech bubble' },
];

export const CANVAS_FONTS: { id: string; label: string; css: string }[] = [
  { id: 'sans', label: 'Sans', css: "'Manrope Variable', 'Manrope', Arial, sans-serif" },
  { id: 'serif', label: 'Serif', css: "'Fraunces Variable', Georgia, 'Times New Roman', serif" },
  { id: 'mono', label: 'Mono', css: "ui-monospace, Menlo, Consolas, monospace" },
  { id: 'hand', label: 'Handwritten', css: "'Segoe Script', 'Bradley Hand', 'Comic Sans MS', cursive" },
  { id: 'marker', label: 'Marker', css: "'Comic Sans MS', 'Chalkboard SE', system-ui, sans-serif" },
];

export const DEFAULT_SWATCHES = ['#1b2033', '#3a55d9', '#0b8261', '#be3873', '#b8730b', '#6346e6', '#0ea5b7', '#c2410c', '#e5534b', '#ffffff'];

export const canvasFontCss = (font: string): string => {
  const found = CANVAS_FONTS.find((f) => f.id === font);
  if (found) return found.css;
  if (font.startsWith('tempo-font-')) return `'${font}', Arial, sans-serif`;
  return `'${font}', Arial, sans-serif`;
};

export const newCanvasId = (prefix = 'cv'): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function createCanvasDoc(prefill?: Partial<DiaryCanvasDoc>): DiaryCanvasDoc {
  const layer: DiaryCanvasLayer = { id: newCanvasId('layer'), name: 'Layer 1', visible: true, objects: [] };
  return {
    version: 1,
    width: 794,
    height: 1123,
    baselineHeight: 1123,
    paper: 'bamboo',
    layers: [layer],
    activeLayerId: layer.id,
    ...prefill,
  };
}

export const cloneDoc = (doc: DiaryCanvasDoc): DiaryCanvasDoc => JSON.parse(JSON.stringify(doc)) as DiaryCanvasDoc;

/** Build an editable page from an old single-image drawing (used when a drawing has no saved layers yet). */
export function docFromImage(dataUrl: string, width = 1000, height = 640): DiaryCanvasDoc {
  const doc = createCanvasDoc({ width, height, baselineHeight: height, paper: 'white' });
  doc.layers[0].objects.push({ id: newCanvasId('img'), kind: 'image', x: 0, y: 0, w: width, h: height, dataUrl, name: 'Drawing' });
  return doc;
}

export function activeLayer(doc: DiaryCanvasDoc): DiaryCanvasLayer {
  return doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[doc.layers.length - 1] ?? doc.layers[0];
}

// ---------------------------------------------------------------------------
// Brush rendering (shared by the editor and the flattened preview)
// ---------------------------------------------------------------------------

const DYNAMICS: Record<CanvasBrush, { velocity: number; taper: number; minFactor: number }> = {
  pen: { velocity: 1, taper: 1, minFactor: 0.22 },
  pencil: { velocity: 0.9, taper: 1, minFactor: 0.28 },
  crayon: { velocity: 0.8, taper: 0.8, minFactor: 0.35 },
  watercolor: { velocity: 0.75, taper: 0.5, minFactor: 0.4 },
  charcoal: { velocity: 0.85, taper: 0.9, minFactor: 0.3 },
  highlighter: { velocity: 0.45, taper: 0.15, minFactor: 0.65 },
  eraser: { velocity: 0.8, taper: 0.6, minFactor: 0.35 },
};

function hashRand(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function baseWidthFor(tool: CanvasBrush, size: number): number {
  if (tool === 'eraser') return size * 1.8;
  if (tool === 'highlighter') return Math.max(8, size * 2.4);
  return Math.max(1, size);
}

function fillPolygon(ctx: CanvasRenderingContext2D, samples: StrokePoint[], widths: number[]) {
  const poly = outlinePolygon(samples, widths);
  if (poly.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(poly[0][0], poly[0][1]);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
  ctx.closePath();
  ctx.fill();
}

function tangentAt(samples: StrokePoint[], i: number): [number, number] {
  const a = samples[Math.max(0, i - 1)];
  const b = samples[Math.min(samples.length - 1, i + 1)];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return [(b.x - a.x) / len, (b.y - a.y) / len];
}

function grainDabs(
  ctx: CanvasRenderingContext2D,
  samples: StrokePoint[],
  widths: number[],
  count: number,
  radiusBase: number,
  radiusSpread: number,
  acrossSpread: number,
  alphaBase: number,
  alphaSpread: number,
  skipChance = 0,
) {
  for (let i = 0; i < samples.length; i++) {
    const w = widths[i];
    const [tx, ty] = tangentAt(samples, i);
    const nx = -ty;
    const ny = tx;
    const s = samples[i];
    for (let k = 0; k < count; k++) {
      if (skipChance > 0 && hashRand(i, k * 4.7 + 4.1) < skipChance) continue;
      const r1 = hashRand(i, k * 4.7 + 1.3);
      const r2 = hashRand(i, k * 4.7 + 2.7);
      const r3 = hashRand(i, k * 4.7 + 3.9);
      const across = (r1 - 0.5) * w * acrossSpread;
      const along = (r2 - 0.5) * 2.2;
      const radius = Math.max(0.3, w * radiusBase * (0.55 + r3 * radiusSpread));
      ctx.globalAlpha = alphaBase + r2 * alphaSpread;
      ctx.beginPath();
      ctx.arc(s.x + nx * across + tx * along, s.y + ny * across + ty * along, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function paintStrokeObject(ctx: CanvasRenderingContext2D, stroke: CanvasStroke, preview = false) {
  const tool = stroke.tool;
  const raw: StrokePoint[] = stroke.points.map((p) => ({ x: p.x, y: p.y, t: p.t, pressure: p.p }));
  if (raw.length === 0) return;
  const samples = smoothStroke(raw, 2);
  const dyn = DYNAMICS[tool];
  const widths = computeWidths(samples, {
    baseWidth: baseWidthFor(tool, stroke.size),
    velocity: stroke.velocity * dyn.velocity,
    taper: dyn.taper,
    minFactor: dyn.minFactor,
  });
  const color = stroke.color;
  const opacity = stroke.opacity;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (tool === 'eraser') {
    ctx.restore();
    return;
  }
  ctx.fillStyle = color;
  if (tool === 'pen') {
    ctx.globalAlpha = opacity;
    fillPolygon(ctx, samples, widths);
    ctx.restore();
    return;
  }
  if (tool === 'highlighter') {
    ctx.globalAlpha = Math.max(0.06, opacity * 0.38);
    fillPolygon(ctx, samples, widths);
    ctx.restore();
    return;
  }
  if (tool === 'pencil') {
    ctx.globalAlpha = opacity * 0.28;
    fillPolygon(ctx, samples, widths);
    grainDabs(ctx, samples, widths, 2, 0.26, 0.34, 0.85, opacity * 0.18, opacity * 0.4);
    ctx.restore();
    return;
  }
  if (tool === 'crayon') {
    ctx.globalAlpha = opacity * 0.2;
    fillPolygon(ctx, samples, widths);
    grainDabs(ctx, samples, widths, 3, 0.24, 0.4, 0.95, opacity * 0.26, opacity * 0.36, 0.1);
    ctx.restore();
    return;
  }
  if (tool === 'charcoal') {
    ctx.globalAlpha = opacity * 0.12;
    fillPolygon(ctx, samples, widths.map((w) => w * 1.14));
    ctx.globalAlpha = opacity * 0.36;
    fillPolygon(ctx, samples, widths);
    grainDabs(ctx, samples, widths, 3, 0.3, 0.45, 1, opacity * 0.26, opacity * 0.34);
    ctx.restore();
    return;
  }
  // Water colour wash.
  ctx.globalAlpha = opacity * 0.08;
  fillPolygon(ctx, samples, widths);
  for (let i = 0; i < samples.length; i++) {
    const w = widths[i];
    const [tx, ty] = tangentAt(samples, i);
    const nx = -ty;
    const ny = tx;
    const s = samples[i];
    const offAcross = (hashRand(i, 5.1) - 0.5) * w * 0.35;
    const offAlong = (hashRand(i, 5.7) - 0.5) * 2;
    const x = s.x + nx * offAcross + tx * offAlong;
    const y = s.y + ny * offAcross + ty * offAlong;
    const radius = Math.max(3.5, w * (0.75 + hashRand(i, 6.3) * 0.5));
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(0.6, color);
    grad.addColorStop(1, 'transparent');
    ctx.globalAlpha = Math.min(0.11, Math.max(0.02, opacity * 0.065 * (0.7 + hashRand(i, 7.1) * 0.6)));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  void preview;
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

function polygonPoints(cx: number, cy: number, rx: number, ry: number, sides: number, rotation: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

function traceShape(ctx: CanvasRenderingContext2D, shape: CanvasShapeObject) {
  const { x, y, w, h, shape: kind } = shape;
  ctx.beginPath();
  switch (kind) {
    case 'rect':
      ctx.rect(x, y, w, h);
      break;
    case 'roundRect': {
      const r = Math.min(w, h) * 0.16;
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      break;
    }
    case 'ellipse':
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'triangle': {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      break;
    }
    case 'rightTriangle': {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      break;
    }
    case 'diamond': {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h / 2);
      ctx.lineTo(x + w / 2, y + h);
      ctx.lineTo(x, y + h / 2);
      ctx.closePath();
      break;
    }
    case 'pentagon':
    case 'hexagon':
    case 'octagon': {
      const sides = kind === 'pentagon' ? 5 : kind === 'hexagon' ? 6 : 8;
      const pts = polygonPoints(x + w / 2, y + h / 2, w / 2, h / 2, sides, kind === 'hexagon' ? 0 : -Math.PI / 2);
      ctx.moveTo(pts[0][0], pts[0][1]);
      pts.slice(1).forEach(([px, py]) => ctx.lineTo(px, py));
      ctx.closePath();
      break;
    }
    case 'star': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const outerX = w / 2;
      const outerY = h / 2;
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const k = i % 2 === 0 ? 1 : 0.42;
        const px = cx + Math.cos(a) * outerX * k;
        const py = cy + Math.sin(a) * outerY * k;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'heart': {
      const top = y + h * 0.28;
      ctx.moveTo(x + w / 2, y + h);
      ctx.bezierCurveTo(x - w * 0.12, y + h * 0.62, x + w * 0.14, y, x + w / 2, top);
      ctx.bezierCurveTo(x + w * 0.86, y, x + w * 1.12, y + h * 0.62, x + w / 2, y + h);
      ctx.closePath();
      break;
    }
    case 'cloud': {
      ctx.moveTo(x + w * 0.22, y + h * 0.85);
      ctx.bezierCurveTo(x - w * 0.04, y + h * 0.85, x - w * 0.04, y + h * 0.45, x + w * 0.2, y + h * 0.46);
      ctx.bezierCurveTo(x + w * 0.18, y + h * 0.12, x + w * 0.56, y + h * 0.04, x + w * 0.64, y + h * 0.33);
      ctx.bezierCurveTo(x + w * 0.92, y + h * 0.2, x + w * 1.08, y + h * 0.56, x + w * 0.88, y + h * 0.78);
      ctx.bezierCurveTo(x + w * 0.8, y + h * 0.9, x + w * 0.62, y + h * 0.86, x + w * 0.22, y + h * 0.85);
      ctx.closePath();
      break;
    }
    case 'plus': {
      const t = Math.min(w, h) * 0.32;
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.moveTo(cx - t / 2, y);
      ctx.lineTo(cx + t / 2, y);
      ctx.lineTo(cx + t / 2, cy - t / 2);
      ctx.lineTo(x + w, cy - t / 2);
      ctx.lineTo(x + w, cy + t / 2);
      ctx.lineTo(cx + t / 2, cy + t / 2);
      ctx.lineTo(cx + t / 2, y + h);
      ctx.lineTo(cx - t / 2, y + h);
      ctx.lineTo(cx - t / 2, cy + t / 2);
      ctx.lineTo(x, cy + t / 2);
      ctx.lineTo(x, cy - t / 2);
      ctx.lineTo(cx - t / 2, cy - t / 2);
      ctx.closePath();
      break;
    }
    case 'bubble': {
      const r = Math.min(w, h) * 0.18;
      const bh = h * 0.8;
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + bh - r);
      ctx.quadraticCurveTo(x + w, y + bh, x + w - r, y + bh);
      ctx.lineTo(x + w * 0.34, y + bh);
      ctx.lineTo(x + w * 0.16, y + h);
      ctx.lineTo(x + w * 0.2, y + bh);
      ctx.lineTo(x + r, y + bh);
      ctx.quadraticCurveTo(x, y + bh, x, y + bh - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      break;
    }
    default:
      break;
  }
}

export function paintShapeObject(ctx: CanvasRenderingContext2D, shape: CanvasShapeObject) {
  ctx.save();
  ctx.globalAlpha = shape.opacity;
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  ctx.lineWidth = Math.max(1, shape.strokeWidth);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (shape.shape === 'line' || shape.shape === 'arrow') {
    const x2 = shape.x2 ?? shape.x + shape.w;
    const y2 = shape.y2 ?? shape.y + shape.h;
    ctx.beginPath();
    ctx.moveTo(shape.x, shape.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    if (shape.shape === 'arrow') {
      const ang = Math.atan2(y2 - shape.y, x2 - shape.x);
      const head = Math.max(10, shape.strokeWidth * 3.2);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - Math.cos(ang - 0.45) * head, y2 - Math.sin(ang - 0.45) * head);
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - Math.cos(ang + 0.45) * head, y2 - Math.sin(ang + 0.45) * head);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  const nx = Math.min(shape.x, shape.x + shape.w);
  const ny = Math.min(shape.y, shape.y + shape.h);
  const nw = Math.abs(shape.w);
  const nh = Math.abs(shape.h);
  const normalised: CanvasShapeObject = { ...shape, x: nx, y: ny, w: nw, h: nh };
  traceShape(ctx, normalised);
  if (shape.fill) {
    ctx.globalAlpha = shape.opacity * 0.28;
    ctx.fill();
    ctx.globalAlpha = shape.opacity;
  }
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Text, images and full document render
// ---------------------------------------------------------------------------

export function textLines(obj: Pick<CanvasTextObject, 'text'>): string[] {
  return obj.text.replace(/\r\n/g, '\n').split('\n');
}

export function paintTextObject(ctx: CanvasRenderingContext2D, obj: CanvasTextObject) {
  ctx.save();
  ctx.fillStyle = obj.color;
  ctx.textBaseline = 'top';
  ctx.font = `${obj.italic ? 'italic ' : ''}${obj.bold ? '700' : '400'} ${Math.max(8, obj.size)}px ${canvasFontCss(obj.font)}`;
  textLines(obj).forEach((line, i) => {
    ctx.fillText(line, obj.x, obj.y + i * obj.size * 1.25);
  });
  ctx.restore();
}

function paintImageObject(ctx: CanvasRenderingContext2D, obj: CanvasImageObject, images: Map<string, HTMLImageElement>) {
  const img = images.get(obj.dataUrl);
  if (!img) return;
  ctx.save();
  ctx.drawImage(img, obj.x, obj.y, obj.w, obj.h);
  ctx.restore();
}

export function paintCanvasObject(ctx: CanvasRenderingContext2D, obj: CanvasObject, images: Map<string, HTMLImageElement>) {
  const rotation = obj.rotation ?? 0;
  if (!rotation) {
    if (obj.kind === 'stroke') paintStrokeObject(ctx, obj);
    else if (obj.kind === 'shape') paintShapeObject(ctx, obj);
    else if (obj.kind === 'text') paintTextObject(ctx, obj);
    else paintImageObject(ctx, obj, images);
    return;
  }
  const b = objectBounds(obj);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.translate(-cx, -cy);
  if (obj.kind === 'stroke') paintStrokeObject(ctx, obj);
  else if (obj.kind === 'shape') paintShapeObject(ctx, obj);
  else if (obj.kind === 'text') paintTextObject(ctx, obj);
  else paintImageObject(ctx, obj, images);
  ctx.restore();
}

export function paintPaper(ctx: CanvasRenderingContext2D, paper: CanvasPaper, w: number, h: number) {
  ctx.save();
  const base: Record<CanvasPaper, string> = {
    bamboo: '#f6eedd',
    cream: '#fbf5e6',
    white: '#ffffff',
    lined: '#fffdf7',
    grid: '#fdfcf9',
    dots: '#fffdf8',
    dark: '#1c2130',
  };
  ctx.fillStyle = base[paper];
  ctx.fillRect(0, 0, w, h);

  if (paper === 'bamboo' || paper === 'cream') {
    // Warm fibre wash, like bamboo paper.
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(214, 184, 131, 0.16)');
    grad.addColorStop(0.5, 'rgba(255, 248, 229, 0.1)');
    grad.addColorStop(1, 'rgba(198, 166, 112, 0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    if (paper === 'bamboo') {
      for (let i = 0; i < 140; i++) {
        const x = hashRand(i, 1.7) * w;
        const y = hashRand(i, 2.9) * h;
        const len = 20 + hashRand(i, 4.3) * 90;
        ctx.strokeStyle = `rgba(150, 120, 70, ${0.03 + hashRand(i, 5.5) * 0.05})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y + (hashRand(i, 6.1) - 0.5) * 6);
        ctx.stroke();
      }
    }
  } else if (paper === 'lined') {
    ctx.strokeStyle = 'rgba(110, 135, 180, 0.24)';
    ctx.lineWidth = 1;
    for (let y = 64; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(w - 36, y);
      ctx.stroke();
    }
  } else if (paper === 'grid') {
    ctx.strokeStyle = 'rgba(110, 135, 180, 0.2)';
    ctx.lineWidth = 1;
    for (let x = 40; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 40; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (paper === 'dots') {
    ctx.fillStyle = 'rgba(110, 135, 180, 0.35)';
    for (let x = 32; x < w; x += 28) {
      for (let y = 32; y < h; y += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (paper === 'dark') {
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 48; y < h; y += 48) ctx.fillRect(0, y, w, 1);
  }
  ctx.restore();
}

export function renderCanvasDoc(ctx: CanvasRenderingContext2D, doc: DiaryCanvasDoc, images: Map<string, HTMLImageElement>) {
  ctx.save();
  ctx.clearRect(0, 0, doc.width, doc.height);
  paintPaper(ctx, doc.paper, doc.width, doc.height);
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const obj of layer.objects) paintCanvasObject(ctx, obj, images);
  }
  ctx.restore();
}

/** Load every image used by the page into a cache. Resolves once all are ready. */
export async function loadDocImages(doc: DiaryCanvasDoc, cache: Map<string, HTMLImageElement>): Promise<void> {
  const urls = new Set<string>();
  doc.layers.forEach((l) => l.objects.forEach((o) => { if (o.kind === 'image') urls.add(o.dataUrl); }));
  const pending: Promise<void>[] = [];
  urls.forEach((url) => {
    if (cache.has(url)) return;
    pending.push(
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          cache.set(url, img);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = url;
      }),
    );
  });
  await Promise.all(pending);
}

/** Flatten a page into a PNG data URL for the diary card, preview and export. */
export async function renderDocToDataUrl(doc: DiaryCanvasDoc, maxWidth = 1400): Promise<string> {
  const cache = new Map<string, HTMLImageElement>();
  await loadDocImages(doc, cache);
  const scale = Math.min(1, maxWidth / doc.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(doc.width * scale));
  canvas.height = Math.max(1, Math.round(doc.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(scale, scale);
  renderCanvasDoc(ctx, doc, cache);
  return canvas.toDataURL('image/png');
}

// ---------------------------------------------------------------------------
// Bounds and hit testing (used by the select and eraser tools)
// ---------------------------------------------------------------------------

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function objectBounds(obj: CanvasObject): Bounds {
  if (obj.kind === 'stroke') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const pad = Math.max(2, obj.size);
    for (const p of obj.points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    if (!isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  }
  if (obj.kind === 'image') return { x: obj.x, y: obj.y, w: obj.w, h: obj.h };
  if (obj.kind === 'shape') {
    if (obj.shape === 'line' || obj.shape === 'arrow') {
      const x2 = obj.x2 ?? obj.x + obj.w;
      const y2 = obj.y2 ?? obj.y + obj.h;
      const pad = obj.strokeWidth + 6;
      return { x: Math.min(obj.x, x2) - pad, y: Math.min(obj.y, y2) - pad, w: Math.abs(x2 - obj.x) + pad * 2, h: Math.abs(y2 - obj.y) + pad * 2 };
    }
    return { x: Math.min(obj.x, obj.x + obj.w), y: Math.min(obj.y, obj.y + obj.h), w: Math.abs(obj.w), h: Math.abs(obj.h) };
  }
  const lines = textLines(obj);
  const maxLen = Math.max(1, ...lines.map((l) => l.length));
  const approxW = Math.max(obj.size, maxLen * obj.size * 0.58);
  return { x: obj.x, y: obj.y, w: approxW, h: Math.max(1, lines.length) * obj.size * 1.25 };
}

export function translateObject(obj: CanvasObject, dx: number, dy: number): CanvasObject {
  if (obj.kind === 'stroke') {
    return { ...obj, points: obj.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) };
  }
  if (obj.kind === 'shape' && (obj.shape === 'line' || obj.shape === 'arrow')) {
    return { ...obj, x: obj.x + dx, y: obj.y + dy, x2: (obj.x2 ?? obj.x + obj.w) + dx, y2: (obj.y2 ?? obj.y + obj.h) + dy };
  }
  return { ...obj, x: obj.x + dx, y: obj.y + dy };
}

export function objectContainsPoint(obj: CanvasObject, x: number, y: number, pad = 0): boolean {
  const b = objectBounds(obj);
  return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
}

/** Topmost object on the active layer at a point. */
export function hitObject(doc: DiaryCanvasDoc, x: number, y: number, pad = 4): CanvasObject | null {
  const layer = activeLayer(doc);
  if (!layer || !layer.visible) return null;
  for (let i = layer.objects.length - 1; i >= 0; i--) {
    if (objectContainsPoint(layer.objects[i], x, y, pad)) return layer.objects[i];
  }
  return null;
}

export function objectCenter(obj: CanvasObject): { x: number; y: number } {
  const b = objectBounds(obj);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** Remove objects touched by an eraser dab. */
export function eraseAt(doc: DiaryCanvasDoc, x: number, y: number, radius: number): boolean {
  const layer = activeLayer(doc);
  if (!layer) return false;
  const before = layer.objects.length;
  layer.objects = layer.objects.filter((obj) => {
    const b = objectBounds(obj);
    const cx = Math.max(b.x, Math.min(x, b.x + b.w));
    const cy = Math.max(b.y, Math.min(y, b.y + b.h));
    return Math.hypot(cx - x, cy - y) > radius;
  });
  return layer.objects.length !== before;
}

export function pointFromEvent(
  canvas: HTMLCanvasElement,
  doc: DiaryCanvasDoc,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * doc.width,
    y: ((clientY - rect.top) / rect.height) * doc.height,
  };
}

export function makeStroke(tool: CanvasBrush, color: string, opacity: number, size: number, velocity: number, points: CanvasPoint[]): CanvasStroke {
  return { id: newCanvasId('st'), kind: 'stroke', tool, color, opacity, size, velocity, points };
}

export type { CanvasObject, CanvasImageObject, CanvasShapeObject, CanvasTextObject, CanvasStroke };
