import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Eraser, Save, Trash2, Undo2 } from 'lucide-react';
import { Modal } from './Modal';
import { computeWidths, outlinePolygon, smoothStroke, type StrokePoint } from '../lib/drawing';

type DrawTool = 'pen' | 'pencil' | 'crayon' | 'watercolor' | 'charcoal' | 'highlighter' | 'eraser';

const TOOLS: { id: DrawTool; label: string; hint: string }[] = [
  { id: 'pen', label: 'Pen', hint: 'Smooth ink line that thins when you move fast' },
  { id: 'pencil', label: 'Pencil', hint: 'Thin grainy line' },
  { id: 'crayon', label: 'Crayon', hint: 'Waxy textured stroke' },
  { id: 'watercolor', label: 'Water colour', hint: 'Soft wet wash' },
  { id: 'charcoal', label: 'Charcoal', hint: 'Dark dusty stroke' },
  { id: 'highlighter', label: 'Highlighter', hint: 'Wide translucent marker' },
  { id: 'eraser', label: 'Eraser', hint: 'Remove drawn marks' },
];

/** Per-tool velocity response, end taper and thinnest width factor. */
const DYNAMICS: Record<DrawTool, { velocity: number; taper: number; minFactor: number }> = {
  pen: { velocity: 1, taper: 1, minFactor: 0.22 },
  pencil: { velocity: 0.9, taper: 1, minFactor: 0.28 },
  crayon: { velocity: 0.8, taper: 0.8, minFactor: 0.35 },
  watercolor: { velocity: 0.75, taper: 0.5, minFactor: 0.4 },
  charcoal: { velocity: 0.85, taper: 0.9, minFactor: 0.3 },
  highlighter: { velocity: 0.45, taper: 0.15, minFactor: 0.65 },
  eraser: { velocity: 0.8, taper: 0.6, minFactor: 0.35 },
};

const SWATCHES = ['#1b2033', '#3a55d9', '#0b8261', '#be3873', '#b8730b', '#6346e6', '#0ea5b7', '#c2410c', '#ffffff'];

const CANVAS_W = 1000;
const CANVAS_H = 620;

/** Deterministic random value for a grain mark so live redraws stay stable. */
function hashRand(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function baseWidthFor(tool: DrawTool, size: number): number {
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

function paintStroke(
  ctx: CanvasRenderingContext2D,
  tool: DrawTool,
  samples: StrokePoint[],
  widths: number[],
  color: string,
  opacity: number,
  preview: boolean,
) {
  if (samples.length === 0) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (tool === 'eraser') {
    if (preview) {
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = 'rgb(108, 122, 148)';
      fillPolygon(ctx, samples, widths);
    } else {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000';
      fillPolygon(ctx, samples, widths);
    }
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

  // Water colour: a light wash body plus overlapping soft blobs that follow the variable width.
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
}

interface DiaryDrawingModalProps {
  initial?: string;
  onClose: () => void;
  onSave: (dataUrl: string) => void;
}

/** Freehand drawing canvas with velocity-sensitive brush tools, opacity, colour and size controls. */
export function DiaryDrawingModal({ initial, onClose, onSave }: DiaryDrawingModalProps) {
  const baseRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const pointerRef = useRef<number | null>(null);
  const strokeRef = useRef<StrokePoint[]>([]);
  const undoRef = useRef<ImageData[]>([]);
  const [tool, setTool] = useState<DrawTool>('pen');
  const [color, setColor] = useState('#1b2033');
  const [opacity, setOpacity] = useState(0.9);
  const [size, setSize] = useState(6);
  const [velocity, setVelocity] = useState(0.7);
  const [hasMarks, setHasMarks] = useState(!!initial);
  const [undoCount, setUndoCount] = useState(0);

  useEffect(() => {
    const canvas = baseRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    if (!initial) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(CANVAS_W / img.width, CANVAS_H / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (CANVAS_W - w) / 2, (CANVAS_H - h) / 2, w, h);
      setHasMarks(true);
    };
    img.src = initial;
  }, [initial]);

  const toPoint = (ev: { clientX: number; clientY: number; timeStamp: number; pressure: number }) => {
    const canvas = baseRef.current;
    if (!canvas) return { x: 0, y: 0, t: ev.timeStamp, pressure: ev.pressure };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((ev.clientY - rect.top) / rect.height) * CANVAS_H,
      t: ev.timeStamp || performance.now(),
      pressure: ev.pressure,
    };
  };

  const pushUndo = () => {
    const canvas = baseRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const snapshot = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    undoRef.current = [...undoRef.current.slice(-11), snapshot];
    setUndoCount(undoRef.current.length);
  };

  const restore = (snapshot: ImageData) => {
    const ctx = baseRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(snapshot, 0, 0);
  };

  const undo = () => {
    const snapshot = undoRef.current.pop();
    setUndoCount(undoRef.current.length);
    if (snapshot) restore(snapshot);
  };

  const clear = () => {
    pushUndo();
    const ctx = baseRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    liveRef.current?.getContext('2d')?.clearRect(0, 0, CANVAS_W, CANVAS_H);
    setHasMarks(false);
  };

  const strokeWidths = (samples: StrokePoint[]) => {
    const dyn = DYNAMICS[tool];
    return computeWidths(samples, {
      baseWidth: baseWidthFor(tool, size),
      velocity: velocity * dyn.velocity,
      taper: dyn.taper,
      minFactor: dyn.minFactor,
    });
  };

  const renderLive = () => {
    const live = liveRef.current;
    const ctx = live?.getContext('2d');
    if (!live || !ctx) return;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    const raw = strokeRef.current;
    if (raw.length === 0) return;
    const samples = smoothStroke(raw, 2);
    paintStroke(ctx, tool, samples, strokeWidths(samples), color, opacity, true);
  };

  const commitLive = () => {
    const base = baseRef.current?.getContext('2d');
    const live = liveRef.current;
    if (!base || !live) return;
    const raw = strokeRef.current;
    if (raw.length > 0) {
      if (tool === 'eraser') {
        const samples = smoothStroke(raw, 2);
        paintStroke(base, 'eraser', samples, strokeWidths(samples), color, 1, false);
      } else {
        base.save();
        base.globalAlpha = 1;
        base.globalCompositeOperation = 'source-over';
        base.drawImage(live, 0, 0);
        base.restore();
      }
    }
    live.getContext('2d')?.clearRect(0, 0, CANVAS_W, CANVAS_H);
    strokeRef.current = [];
  };

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerRef.current = e.pointerId;
    pushUndo();
    drawingRef.current = true;
    strokeRef.current = [toPoint(e.nativeEvent)];
    renderLive();
    setHasMarks(true);
  };

  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || pointerRef.current !== e.pointerId) return;
    e.preventDefault();
    const native = e.nativeEvent;
    const coalesced = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const list = coalesced.length > 0 ? coalesced : [native];
    const raw = strokeRef.current;
    let added = false;
    for (const ev of list) {
      const p = toPoint(ev);
      const prev = raw[raw.length - 1];
      if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) < 0.7) {
        prev.pressure = p.pressure;
        continue;
      }
      if (prev && p.t <= prev.t) p.t = prev.t + 0.1;
      raw.push(p);
      added = true;
    }
    if (added) renderLive();
  };

  const finishStroke = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || pointerRef.current !== e.pointerId) return;
    drawingRef.current = false;
    pointerRef.current = null;
    commitLive();
  };

  const save = () => {
    const canvas = baseRef.current;
    if (!canvas) return;
    onSave(canvas.toDataURL('image/png'));
    onClose();
  };

  return (
    <Modal title="Draw in your diary" onClose={onClose} size="xl">
      <div className="dr-modal">
        <div className="dr-tools" role="toolbar" aria-label="Drawing tools">
          <div className="dr-tool-row">
            {TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`dr-tool ${tool === t.id ? 'is-active' : ''}`}
                onClick={() => setTool(t.id)}
                aria-pressed={tool === t.id}
                title={t.hint}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="dr-controls">
            <label className="dr-control dr-colour">
              <span>Colour</span>
              <div className="dr-swatches">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`dr-swatch ${color.toLowerCase() === c ? 'is-active' : ''}`}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                    aria-label={`Colour ${c}`}
                  />
                ))}
                <input type="color" className="dr-color-input" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Custom colour" title="Custom colour" />
              </div>
            </label>
            <label className="dr-control">
              <span>Opacity <em>{Math.round(opacity * 100)}%</em></span>
              <input type="range" min={0.05} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} aria-label="Brush opacity" />
            </label>
            <label className="dr-control">
              <span>Size <em>{size}px</em></span>
              <input type="range" min={1} max={60} step={1} value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label="Brush size" />
            </label>
            <label className="dr-control">
              <span>Velocity <em>{Math.round(velocity * 100)}%</em></span>
              <input type="range" min={0} max={1} step={0.05} value={velocity} onChange={(e) => setVelocity(Number(e.target.value))} aria-label="Velocity dynamics" />
            </label>
            <div className="dr-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={undo} disabled={undoCount === 0}><Undo2 size={15} /> Undo</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={clear} disabled={!hasMarks}><Trash2 size={15} /> Clear</button>
            </div>
          </div>
        </div>

        <div className="dr-canvas-wrap">
          <canvas
            ref={baseRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="dr-canvas"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            aria-label="Drawing canvas"
          />
          <canvas ref={liveRef} width={CANVAS_W} height={CANVAS_H} className="dr-canvas dr-canvas-layer" aria-hidden="true" />
        </div>

        <div className="modal-actions-row">
          <div className="modal-actions-left">
            <span className="dr-active-hint"><Eraser size={13} /> {TOOLS.find((t) => t.id === tool)?.label} · {Math.round(opacity * 100)}% · {size}px · velocity {Math.round(velocity * 100)}%</span>
          </div>
          <div className="modal-actions-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={save}><Save size={15} /> Save drawing</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
