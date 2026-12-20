import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Brush,
  Check,
  Droplet,
  Eraser,
  Eye,
  EyeOff,
  Feather,
  Highlighter,
  ImagePlus,
  BoxSelect,
  Lasso,
  Layers,
  Merge,
  PaintBucket,
  Move,
  Palette,
  PenTool,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  Save,
  Shapes,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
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
import {
  BRUSH_OPTIONS,
  CANVAS_FONTS,
  DEFAULT_SWATCHES,
  PAGE_PRESETS,
  PAPER_OPTIONS,
  SHAPE_OPTIONS,
  activeLayer,
  canvasFontCss,
  cloneDoc,
  createCanvasDoc,
  docFromImage,
  eraseAt,
  hitObject,
  loadDocImages,
  makeStroke,
  newCanvasId,
  objectBounds,
  paintCanvasObject,
  paintPaper,
  paintShapeObject,
  paintStrokeObject,
  pointFromEvent,
  renderCanvasDoc,
  renderDocToDataUrl,
  translateObject,
} from '../lib/canvasDoc';

type Tool = 'brush' | 'shape' | 'text' | 'select' | 'selectRect' | 'selectLasso' | 'bucket' | 'picker';
type Panel = 'brush' | 'shapes' | 'text' | 'image' | 'layers' | 'page' | 'color' | null;

const BRUSH_ICONS: Record<CanvasBrush, typeof PenTool> = {
  pen: PenTool,
  pencil: Pencil,
  crayon: Brush,
  watercolor: Droplet,
  charcoal: Feather,
  highlighter: Highlighter,
  eraser: Eraser,
};

const SWATCH_KEY = 'tempo.diary.swatches.v1';

function pointInPolygon(x: number, y: number, pts: { x: number; y: number }[]): boolean {
  if (pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function floodFill(ctx: CanvasRenderingContext2D, startX: number, startY: number, hexColor: string) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  if (startX < 0 || startY < 0 || startX >= w || startY >= h) return;
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const si = (startY * w + startX) * 4;
  const tr = data[si];
  const tg = data[si + 1];
  const tb = data[si + 2];
  const ta = data[si + 3];
  const [fr, fg, fb] = hexToRgb(hexColor);
  if (tr === fr && tg === fg && tb === fb && ta === 255) return;
  const stack: number[] = [startX, startY];
  const visited = new Uint8Array(w * h);
  const key = (x: number, y: number) => y * w + x;
  while (stack.length) {
    const y = stack.pop() as number;
    const x = stack.pop() as number;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const k = key(x, y);
    if (visited[k]) continue;
    const i = k * 4;
    if (data[i] !== tr || data[i + 1] !== tg || data[i + 2] !== tb || data[i + 3] !== ta) continue;
    visited[k] = 1;
    data[i] = fr;
    data[i + 1] = fg;
    data[i + 2] = fb;
    data[i + 3] = 255;
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }
  ctx.putImageData(img, 0, 0);
}

const loadSwatches = (): string[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(SWATCH_KEY) || '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((c): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)) : [];
  } catch {
    return [];
  }
};

// ---------------------------------------------------------------------------
// Colour wheel
// ---------------------------------------------------------------------------

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const hp = (h % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = v - c;
  const to = (n: number) => Math.round(Math.max(0, Math.min(1, n + m)) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function ColorWheel({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hue, setHue] = useState(210);
  const [sat, setSat] = useState(0.7);
  const [val, setVal] = useState(0.65);
  const dragging = useRef(false);
  const SIZE = 168;
  const R = SIZE / 2;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const img = ctx.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const dx = x - R;
        const dy = y - R;
        const dist = Math.hypot(dx, dy);
        const i = (y * SIZE + x) * 4;
        if (dist > R) {
          img.data[i + 3] = 0;
          continue;
        }
        const h = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        const s = Math.min(1, dist / R);
        const c = val * s;
        const hp = h / 60;
        const xx = c * (1 - Math.abs((hp % 2) - 1));
        let r = 0, g = 0, b = 0;
        if (hp < 1) [r, g, b] = [c, xx, 0];
        else if (hp < 2) [r, g, b] = [xx, c, 0];
        else if (hp < 3) [r, g, b] = [0, c, xx];
        else if (hp < 4) [r, g, b] = [0, xx, c];
        else if (hp < 5) [r, g, b] = [xx, 0, c];
        else [r, g, b] = [c, 0, xx];
        const m = val - c;
        img.data[i] = Math.round((r + m) * 255);
        img.data[i + 1] = Math.round((g + m) * 255);
        img.data[i + 2] = Math.round((b + m) * 255);
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [val]);

  const pick = (e: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SIZE - R;
    const y = ((e.clientY - rect.top) / rect.height) * SIZE - R;
    const dist = Math.min(R, Math.hypot(x, y));
    const h = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    const s = dist / R;
    setHue(h);
    setSat(s);
    onChange(hsvToHex(h, s, val));
  };

  const markerX = R + Math.cos((hue * Math.PI) / 180) * sat * R;
  const markerY = R + Math.sin((hue * Math.PI) / 180) * sat * R;

  return (
    <div className="ce-wheel">
      <div className="ce-wheel-disc" style={{ width: SIZE, height: SIZE }}>
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            pick(e);
          }}
          onPointerMove={(e) => {
            if (dragging.current) pick(e);
          }}
          onPointerUp={() => { dragging.current = false; }}
          onPointerCancel={() => { dragging.current = false; }}
          aria-label="Colour wheel"
        />
        <span className="ce-wheel-marker" style={{ left: markerX, top: markerY, background: value }} />
      </div>
      <label className="ce-wheel-value">
        <span>Brightness</span>
        <input
          type="range"
          min={0.08}
          max={1}
          step={0.02}
          value={val}
          onChange={(e) => {
            const v = Number(e.target.value);
            setVal(v);
            onChange(hsvToHex(hue, sat, v));
          }}
        />
      </label>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small shape thumbnail for the shapes menu
// ---------------------------------------------------------------------------

function ShapeThumb({ kind }: { kind: CanvasShapeKind }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      {kind === 'line' && <line x1="4" y1="20" x2="20" y2="4" {...common} />}
      {kind === 'arrow' && <><line x1="4" y1="20" x2="20" y2="4" {...common} /><polyline points="12 4 20 4 20 12" {...common} /></>}
      {kind === 'rect' && <rect x="4" y="6" width="16" height="12" {...common} />}
      {kind === 'roundRect' && <rect x="4" y="6" width="16" height="12" rx="4" {...common} />}
      {kind === 'ellipse' && <ellipse cx="12" cy="12" rx="8" ry="6" {...common} />}
      {kind === 'triangle' && <polygon points="12 4 20 19 4 19" {...common} />}
      {kind === 'rightTriangle' && <polygon points="5 5 5 19 19 19" {...common} />}
      {kind === 'diamond' && <polygon points="12 3 21 12 12 21 3 12" {...common} />}
      {kind === 'pentagon' && <polygon points="12 3 21 10 17 20 7 20 3 10" {...common} />}
      {kind === 'hexagon' && <polygon points="8 4 16 4 21 12 16 20 8 20 3 12" {...common} />}
      {kind === 'octagon' && <polygon points="8 3 16 3 21 8 21 16 16 21 8 21 3 16 3 8" {...common} />}
      {kind === 'star' && <polygon points="12 3 14.6 9 21 9.4 16 13.6 17.6 20 12 16.6 6.4 20 8 13.6 3 9.4 9.4 9" {...common} />}
      {kind === 'heart' && <path d="M12 20C4 14 3 8 7 6c2-1 4 0 5 2 1-2 3-3 5-2 4 2 3 8-5 14z" {...common} />}
      {kind === 'cloud' && <path d="M7 18h10a4 4 0 0 0 .6-7.9A5 5 0 0 0 8 9.2 4.4 4.4 0 0 0 7 18z" {...common} />}
      {kind === 'plus' && <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" {...common} />}
      {kind === 'bubble' && <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" {...common} />}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

interface DiaryCanvasEditorProps {
  initial?: DiaryCanvasDoc;
  /** Old drawing PNG (no layers yet). It is placed on the first layer so it can be edited. */
  fallbackImage?: string;
  title?: string;
  customFonts?: { name: string; family: string }[];
  onClose: () => void;
  onSave: (doc: DiaryCanvasDoc, previewDataUrl: string) => void;
}

type Drag =
  | { type: 'stroke'; before: DiaryCanvasDoc; stroke: CanvasStroke }
  | { type: 'shape'; before: DiaryCanvasDoc; shape: CanvasShapeObject; startX: number; startY: number }
  | { type: 'erase'; before: DiaryCanvasDoc; changed: boolean }
  | { type: 'move'; before: DiaryCanvasDoc; original: CanvasObject; startX: number; startY: number; changed: boolean }
  | { type: 'resize'; before: DiaryCanvasDoc; original: CanvasObject; startBounds: { x: number; y: number; w: number; h: number }; startX: number; startY: number; changed: boolean }
  | { type: 'rotate'; before: DiaryCanvasDoc; original: CanvasObject; center: { x: number; y: number }; startAngle: number; changed: boolean }
  | { type: 'marquee'; before: DiaryCanvasDoc; mode: 'rect' | 'lasso'; startX: number; startY: number; x: number; y: number; points: { x: number; y: number }[] };

interface TextDraft {
  x: number;
  y: number;
  text: string;
  font: string;
  size: number;
  color: string;
  bold: boolean;
  italic: boolean;
  editId?: string;
}

export function DiaryCanvasEditor({ initial, fallbackImage, title, customFonts = [], onClose, onSave }: DiaryCanvasEditorProps) {
  const [doc, setDoc] = useState<DiaryCanvasDoc>(() => {
    if (initial) return cloneDoc(initial);
    if (fallbackImage) return docFromImage(fallbackImage);
    return createCanvasDoc();
  });
  const docRef = useRef(doc);
  docRef.current = doc;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const rafRef = useRef<number | null>(null);
  const historyRef = useRef<{ past: DiaryCanvasDoc[]; future: DiaryCanvasDoc[] }>({ past: [], future: [] });
  const [histVer, setHistVer] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const [tool, setTool] = useState<Tool>('brush');
  const [brush, setBrush] = useState<CanvasBrush>('pen');
  const [shapeKind, setShapeKind] = useState<CanvasShapeKind>('rect');
  const [shapeFill, setShapeFill] = useState(false);
  const [color, setColor] = useState('#1b2033');
  const [size, setSize] = useState(6);
  const [opacity, setOpacity] = useState(0.9);
  const [velocity, setVelocity] = useState(0.7);
  const [panel, setPanel] = useState<Panel>('brush');
  const [customSwatches, setCustomSwatches] = useState<string[]>(() => loadSwatches());
  const [swatchOpen, setSwatchOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
  const [textFont, setTextFont] = useState('sans');
  const [textSize, setTextSize] = useState(34);
  const [textBold, setTextBold] = useState(false);
  const [textItalic, setTextItalic] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [status, setStatus] = useState('');
  const [floatPos, setFloatPos] = useState(() => ({ x: 16, y: 16 }));
  const floatDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const initialSnapshot = useRef(JSON.stringify(doc));

  const startFloatDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    floatDragRef.current = { startX: e.clientX, startY: e.clientY, origX: floatPos.x, origY: floatPos.y };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const onMove = (ev: PointerEvent) => {
      const d = floatDragRef.current;
      if (!d) return;
      setFloatPos({ x: d.origX + (ev.clientX - d.startX), y: d.origY + (ev.clientY - d.startY) });
    };
    const onUp = () => {
      floatDragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const say = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((t) => (t === message ? '' : t)), 2600);
  };

  // ------------------------------------------------------------------ drawing
  const draw = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const current = docRef.current;
    if (canvas.width !== current.width || canvas.height !== current.height) {
      canvas.width = current.width;
      canvas.height = current.height;
    }
    renderCanvasDoc(ctx, current, imageCacheRef.current);
    const drag = dragRef.current;
    if (drag?.type === 'stroke') {
      paintStrokeObject(ctx, drag.stroke, true);
    } else if (drag?.type === 'shape') {
      paintShapeObject(ctx, drag.shape);
    } else if (drag?.type === 'marquee') {
      ctx.save();
      ctx.strokeStyle = '#4f6ef7';
      ctx.fillStyle = 'rgba(79, 110, 247, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      if (drag.mode === 'rect') {
        const x = Math.min(drag.startX, drag.x);
        const y = Math.min(drag.startY, drag.y);
        const w = Math.abs(drag.x - drag.startX);
        const h = Math.abs(drag.y - drag.startY);
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
      } else {
        ctx.beginPath();
        if (drag.points.length > 0) {
          ctx.moveTo(drag.points[0].x, drag.points[0].y);
          drag.points.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (selectedIds.length > 0) {
      const layer = activeLayer(current);
      selectedIds.forEach((sid) => {
        const obj = layer.objects.find((o) => o.id === sid);
        if (!obj) return;
        const b = objectBounds(obj);
        ctx.save();
        ctx.strokeStyle = '#4f6ef7';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
        ctx.setLineDash([]);
        // Rotation handle at top centre.
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#4f6ef7';
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, b.y - 14, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(b.x + b.w / 2, b.y - 7);
        ctx.lineTo(b.x + b.w / 2, b.y);
        ctx.stroke();
        if (obj.kind === 'image' || (obj.kind === 'shape' && obj.shape !== 'line' && obj.shape !== 'arrow')) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#4f6ef7';
          ctx.beginPath();
          ctx.arc(b.x + b.w + 3, b.y + b.h + 3, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
                 ctx.restore();
       });
     }
   };

  const scheduleDraw = () => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      draw();
    });
  };

  // Load images and redraw when the document changes.
  useEffect(() => {
    let alive = true;
    void loadDocImages(doc, imageCacheRef.current).then(() => {
      if (alive) scheduleDraw();
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // ------------------------------------------------------------------ history
  const bumpHistory = () => setHistVer((v) => v + 1);
  const pushSnapshot = (before: DiaryCanvasDoc) => {
    historyRef.current.past = [...historyRef.current.past.slice(-19), before];
    historyRef.current.future = [];
    bumpHistory();
  };
  const undo = () => {
    const h = historyRef.current;
    const prev = h.past.pop();
    if (!prev) return;
    h.future = [cloneDoc(docRef.current), ...h.future.slice(0, 19)];
    setDoc(prev);
    setSelectedIds([]);
    bumpHistory();
  };
  const redo = () => {
    const h = historyRef.current;
    const next = h.future.shift();
    if (!next) return;
    h.past = [...h.past.slice(-19), cloneDoc(docRef.current)];
    setDoc(next);
    setSelectedIds([]);
    bumpHistory();
  };
  void histVer;

  const mutateDoc = (fn: (draft: DiaryCanvasDoc) => void, before?: DiaryCanvasDoc) => {
    pushSnapshot(before ?? cloneDoc(docRef.current));
    const next = cloneDoc(docRef.current);
    fn(next);
    setDoc(next);
  };

  const growPageIfNeeded = (y: number) => {
    const current = docRef.current;
    if (y > current.height - 90 && current.height < 12000) {
      const next = { ...current, height: Math.min(12000, Math.max(current.height + 200, Math.ceil((y + 280) / 50) * 50)) };
      docRef.current = next;
      setDoc(next);
    }
  };

  // ------------------------------------------------------------------ pointer
  const toDocPoint = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    return pointFromEvent(canvas, docRef.current, e.clientX, e.clientY);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (textDraft) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const pt = toDocPoint(e);
    const t = e.timeStamp || performance.now();
    const pressure = e.pressure || 0.5;

    if (tool === 'picker') {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const px = Math.max(0, Math.min(canvas.width - 1, Math.round(pt.x)));
        const py = Math.max(0, Math.min(canvas.height - 1, Math.round(pt.y)));
        try {
          const data = ctx.getImageData(px, py, 1, 1).data;
          const hex = `#${[data[0], data[1], data[2]].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
          setColor(hex);
          setTool('brush');
          setPanel('color');
          say(`Picked ${hex}`);
        } catch {
          say('Could not pick a colour here.');
        }
      }
      return;
    }

    if (tool === 'text') {
      setTextDraft({ x: pt.x, y: pt.y, text: '', font: textFont, size: textSize, color, bold: textBold, italic: textItalic });
      return;
    }

    if (tool === 'bucket') {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const w = docRef.current.width;
      const h = docRef.current.height;
      const refCanvas = document.createElement('canvas');
      refCanvas.width = w;
      refCanvas.height = h;
      const rctx = refCanvas.getContext('2d');
      if (!rctx) return;
      renderCanvasDoc(rctx, docRef.current, imageCacheRef.current);
      const refImg = rctx.getImageData(0, 0, w, h);
      const ri = refImg.data;
      const startX = Math.round(pt.x);
      const startY = Math.round(pt.y);
      if (startX < 0 || startY < 0 || startX >= w || startY >= h) return;
      const si = (startY * w + startX) * 4;
      const tr = ri[si];
      const tg = ri[si + 1];
      const tb = ri[si + 2];
      const ta = ri[si + 3];
      const [fr, fg, fb] = hexToRgb(color);
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const octx = out.getContext('2d');
      if (!octx) return;
      const outImg = octx.createImageData(w, h);
      const od = outImg.data;
      const visited = new Uint8Array(w * h);
      const stack: number[] = [startX, startY];
      while (stack.length) {
        const y = stack.pop() as number;
        const x = stack.pop() as number;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const k = y * w + x;
        if (visited[k]) continue;
        const i = k * 4;
        if (ri[i] !== tr || ri[i + 1] !== tg || ri[i + 2] !== tb || ri[i + 3] !== ta) continue;
        visited[k] = 1;
        od[i] = fr;
        od[i + 1] = fg;
        od[i + 2] = fb;
        od[i + 3] = 255;
        stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
      }
      octx.putImageData(outImg, 0, 0);
      const dataUrl = out.toDataURL('image/png');
      mutateDoc((d) => {
        const layer = activeLayer(d);
        layer.objects.push({ id: newCanvasId('img'), kind: 'image', x: 0, y: 0, w, h, dataUrl, name: 'Bucket fill' });
      });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'select' || tool === 'selectRect' || tool === 'selectLasso') {
      const layer = activeLayer(docRef.current);
      const hit = hitObject(docRef.current, pt.x, pt.y, 6);
      if (!hit && (tool === 'selectRect' || tool === 'selectLasso')) {
        setSelectedIds([]);
        dragRef.current = { type: 'marquee', before: cloneDoc(docRef.current), mode: tool === 'selectRect' ? 'rect' : 'lasso', startX: pt.x, startY: pt.y, x: pt.x, y: pt.y, points: [pt] };
        e.currentTarget.setPointerCapture(e.pointerId);
        scheduleDraw();
        return;
      }
      if (!hit) {
        setSelectedIds([]);
        setStatus('');
        return;
      }
      setSelectedIds([hit.id]);
      const b = objectBounds(hit);
      const canResize = hit.kind === 'image' || (hit.kind === 'shape' && hit.shape !== 'line' && hit.shape !== 'arrow') || hit.kind === 'stroke';
      const center = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
      if (Math.hypot(pt.x - (b.x + b.w / 2), pt.y - (b.y - 14)) <= 16) {
        dragRef.current = { type: 'rotate', before: cloneDoc(docRef.current), original: JSON.parse(JSON.stringify(hit)) as CanvasObject, center, startAngle: Math.atan2(pt.y - center.y, pt.x - center.x) - (hit.rotation ?? 0), changed: false };
      } else if (canResize && Math.hypot(pt.x - (b.x + b.w + 3), pt.y - (b.y + b.h + 3)) <= 30) {
        dragRef.current = { type: 'resize', before: cloneDoc(docRef.current), original: JSON.parse(JSON.stringify(hit)) as CanvasObject, startBounds: { x: b.x, y: b.y, w: b.w, h: b.h }, startX: pt.x, startY: pt.y, changed: false };
      } else {
        dragRef.current = { type: 'move', before: cloneDoc(docRef.current), original: JSON.parse(JSON.stringify(hit)) as CanvasObject, startX: pt.x, startY: pt.y, changed: false };
      }
      void layer;
      return;
    }

    if (tool === 'shape') {
      const base: CanvasShapeObject = {
        id: newCanvasId('sh'),
        kind: 'shape',
        shape: shapeKind,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
        x2: pt.x,
        y2: pt.y,
        color,
        strokeWidth: Math.max(1, size),
        fill: shapeFill,
        opacity,
      };
      dragRef.current = { type: 'shape', before: cloneDoc(docRef.current), shape: base, startX: pt.x, startY: pt.y };
      return;
    }

    // Brush tools.
    if (brush === 'eraser') {
      const before = cloneDoc(docRef.current);
      const next = cloneDoc(docRef.current);
      const changed = eraseAt(next, pt.x, pt.y, Math.max(10, size * 2.4));
      dragRef.current = { type: 'erase', before, changed };
      if (changed) setDoc(next);
      return;
    }
    const stroke = makeStroke(brush, color, opacity, size, velocity, [{ x: pt.x, y: pt.y, t, p: pressure }]);
    dragRef.current = { type: 'stroke', before: cloneDoc(docRef.current), stroke };
    scheduleDraw();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) {
      if (tool === 'brush' || tool === 'shape' || tool === 'text') {
        const p = toDocPoint(e);
        setStatus(`${Math.round(p.x)}, ${Math.round(p.y)}`);
      }
      return;
    }
    e.preventDefault();
    const pt = toDocPoint(e);
    const t = e.timeStamp || performance.now();
    const pressure = e.pressure || 0.5;

    if (drag.type === 'stroke') {
      growPageIfNeeded(pt.y);
      const pts = drag.stroke.points;
      const prev = pts[pts.length - 1];
      if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.7) return;
      pts.push({ x: pt.x, y: pt.y, t: prev && t <= prev.t ? prev.t + 0.1 : t, p: pressure });
      scheduleDraw();
      return;
    }
    if (drag.type === 'marquee') {
      if (drag.mode === 'lasso') drag.points.push(pt);
      drag.x = pt.x;
      drag.y = pt.y;
      scheduleDraw();
      return;
    }
    if (drag.type === 'shape') {
      growPageIfNeeded(pt.y);
      const s = drag.shape;
      if (s.shape === 'line' || s.shape === 'arrow') {
        s.x2 = pt.x;
        s.y2 = pt.y;
      } else {
        s.x = Math.min(drag.startX, pt.x);
        s.y = Math.min(drag.startY, pt.y);
        s.w = Math.abs(pt.x - drag.startX);
        s.h = Math.abs(pt.y - drag.startY);
      }
      scheduleDraw();
      return;
    }
    if (drag.type === 'erase') {
      const next = cloneDoc(docRef.current);
      if (eraseAt(next, pt.x, pt.y, Math.max(10, size * 2.4))) {
        drag.changed = true;
        setDoc(next);
      }
      return;
    }
    if (drag.type === 'move') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      drag.changed = true;
      const next = cloneDoc(docRef.current);
      const layer = activeLayer(next);
      layer.objects = layer.objects.map((o) => (o.id === drag.original.id ? translateObject(drag.original, dx, dy) : o));
      docRef.current = next;
      setDoc(next);
      scheduleDraw();
      return;
    }
    if (drag.type === 'rotate') {
      const angle = Math.atan2(pt.y - drag.center.y, pt.x - drag.center.x);
      const rotation = angle - drag.startAngle;
      if (Math.abs(rotation) < 0.001) return;
      drag.changed = true;
      const next = cloneDoc(docRef.current);
      const layer = activeLayer(next);
      layer.objects = layer.objects.map((o) => (o.id === drag.original.id ? { ...drag.original, rotation } : o));
      docRef.current = next;
      setDoc(next);
      scheduleDraw();
      return;
    }
    if (drag.type === 'resize') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      drag.changed = true;
      const b = drag.startBounds;
      const next = cloneDoc(docRef.current);
      const layer = activeLayer(next);
      const orig = drag.original;
      layer.objects = layer.objects.map((o) => {
        if (o.id !== orig.id) return o;
        if (orig.kind === 'image') {
          const aspect = orig.h / Math.max(1, orig.w);
          const w = Math.max(24, b.w + dx);
          const h = Math.max(24, b.w + dx > 0 && Math.abs(dx) > Math.abs(dy) ? w * aspect : b.h + dy);
          return { ...orig, x: b.x, y: b.y, w, h };
        }
        if (orig.kind === 'shape' && (orig.shape === 'line' || orig.shape === 'arrow')) {
          // Scale the end point around the start point.
          const sx = b.w > 1 ? (b.w + dx) / b.w : 1;
          const sy = b.h > 1 ? (b.h + dy) / b.h : 1;
          const ox2 = orig.x2 ?? orig.x + orig.w;
          const oy2 = orig.y2 ?? orig.y + orig.h;
          return { ...orig, x2: orig.x + (ox2 - orig.x) * sx, y2: orig.y + (oy2 - orig.y) * sy };
        }
        if (orig.kind === 'shape') {
          return { ...orig, x: b.x, y: b.y, w: Math.max(8, b.w + dx), h: Math.max(8, b.h + dy) };
        }
        if (orig.kind === 'stroke') {
          const sx = b.w > 1 ? Math.max(0.2, (b.w + dx) / b.w) : 1;
          const sy = b.h > 1 ? Math.max(0.2, (b.h + dy) / b.h) : 1;
          const cx = b.x + b.w / 2;
          const cy = b.y + b.h / 2;
          return {
            ...orig,
            points: orig.points.map((p) => ({ ...p, x: cx + (p.x - cx) * sx, y: cy + (p.y - cy) * sy })),
          };
        }
        return orig;
      });
      docRef.current = next;
      setDoc(next);
      scheduleDraw();
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (drag.type === 'stroke') {
      if (drag.stroke.points.length > 0) {
        mutateDoc((d) => {
          activeLayer(d).objects.push(drag.stroke);
        }, drag.before);
      }
      scheduleDraw();
      return;
    }
    if (drag.type === 'shape') {
      const s = drag.shape;
      const width = s.shape === 'line' || s.shape === 'arrow' ? Math.hypot((s.x2 ?? s.x) - s.x, (s.y2 ?? s.y) - s.y) : Math.max(s.w, s.h);
      if (width > 3) {
        mutateDoc((d) => {
          activeLayer(d).objects.push(s);
        }, drag.before);
      }
      scheduleDraw();
      return;
    }
    if (drag.type === 'marquee') {
      const layer = activeLayer(docRef.current);
      const minX = Math.min(drag.startX, drag.x);
      const maxX = Math.max(drag.startX, drag.x);
      const minY = Math.min(drag.startY, drag.y);
      const maxY = Math.max(drag.startY, drag.y);
      const picked: string[] = [];
      if (drag.mode === 'rect') {
        for (const obj of layer.objects) {
          const b = objectBounds(obj);
          if (b.x + b.w >= minX && b.x <= maxX && b.y + b.h >= minY && b.y <= maxY) picked.push(obj.id);
        }
      } else {
        const pts = drag.points;
        for (const obj of layer.objects) {
          const b = objectBounds(obj);
          const cx = b.x + b.w / 2;
          const cy = b.y + b.h / 2;
          if (pointInPolygon(cx, cy, pts)) picked.push(obj.id);
        }
      }
      setSelectedIds(picked);
      scheduleDraw();
      return;
    }
    if (drag.type === 'erase') {
      if (drag.changed) pushSnapshot(drag.before);
      return;
    }
    if ((drag.type === 'move' || drag.type === 'resize' || drag.type === 'rotate') && drag.changed) {
      pushSnapshot(drag.before);
    }
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'select') return;
    const pt = toDocPoint(e);
    const hit = hitObject(docRef.current, pt.x, pt.y, 6);
    if (hit?.kind === 'text') {
      setTextDraft({ x: hit.x, y: hit.y, text: hit.text, font: hit.font, size: hit.size, color: hit.color, bold: !!hit.bold, italic: !!hit.italic, editId: hit.id });
    }
  };

  // ------------------------------------------------------------------ text
  const commitText = () => {
    if (!textDraft) return;
    const draft = textDraft;
    if (!draft.text.trim()) {
      setTextDraft(null);
      return;
    }
    mutateDoc((d) => {
      const layer = activeLayer(d);
      if (draft.editId) {
        layer.objects = layer.objects.map((o) =>
          o.id === draft.editId && o.kind === 'text'
            ? { ...o, text: draft.text, color: draft.color, size: draft.size, font: draft.font, bold: draft.bold, italic: draft.italic }
            : o,
        );
      } else {
        const obj: CanvasTextObject = {
          id: newCanvasId('tx'),
          kind: 'text',
          x: draft.x,
          y: draft.y,
          text: draft.text,
          color: draft.color,
          size: draft.size,
          font: draft.font,
          bold: draft.bold,
          italic: draft.italic,
        };
        layer.objects.push(obj);
        growPageIfNeeded(draft.y + draft.size * Math.max(1, draft.text.split('\n').length) * 1.3);
      }
    });
    setTextFont(draft.font);
    setTextSize(draft.size);
    setTextBold(draft.bold);
    setTextItalic(draft.italic);
    setTextDraft(null);
  };

  // ------------------------------------------------------------------ images
  const onPickImage = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const layer = activeLayer(docRef.current);
    const added: CanvasImageObject[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await readImageFile(file, 1200);
        const img = await loadImage(dataUrl);
        const maxW = Math.min(docRef.current.width * 0.62, 420);
        const w = Math.min(maxW, img.width);
        const h = w * (img.height / img.width);
        added.push({
          id: newCanvasId('img'),
          kind: 'image',
          x: Math.round((docRef.current.width - w) / 2 + ((layer.objects.length + added.length) % 5) * 14),
          y: Math.round(docRef.current.height * 0.12 + ((layer.objects.length + added.length) % 5) * 18),
          w,
          h,
          dataUrl,
          name: file.name,
        });
      } catch {
        say(`Could not read ${file.name}`);
      }
    }
    if (added.length > 0) {
      mutateDoc((d) => {
        activeLayer(d).objects.push(...added);
      });
      growPageIfNeeded(Math.max(...added.map((a) => a.y + a.h)) + 80);
      setTool('select');
      setSelectedIds([added[added.length - 1].id]);
      setPanel(null);
      say(added.length === 1 ? 'Photo added. Drag it with Move.' : `${added.length} photos added.`);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  // ------------------------------------------------------------------ layers
  const active = activeLayer(doc);
  const layerIndex = doc.layers.findIndex((l) => l.id === active.id);
  const addLayer = () => {
    mutateDoc((d) => {
      const layer: DiaryCanvasLayer = { id: newCanvasId('layer'), name: `Layer ${d.layers.length + 1}`, visible: true, objects: [] };
      d.layers.push(layer);
      d.activeLayerId = layer.id;
    });
    setSelectedIds([]);
  };
  const deleteLayer = () => {
    if (doc.layers.length <= 1) {
      say('A page needs at least one layer.');
      return;
    }
    mutateDoc((d) => {
      const removedIndex = d.layers.findIndex((l) => l.id === d.activeLayerId);
      d.layers = d.layers.filter((l) => l.id !== d.activeLayerId);
      d.activeLayerId = d.layers[Math.max(0, removedIndex - 1)].id;
    });
    setSelectedIds([]);
  };
  const moveLayer = (dir: 1 | -1) => {
    const index = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
    const target = index + dir;
    if (target < 0 || target >= doc.layers.length) return;
    mutateDoc((d) => {
      const i = d.layers.findIndex((l) => l.id === d.activeLayerId);
      const j = i + dir;
      [d.layers[i], d.layers[j]] = [d.layers[j], d.layers[i]];
    });
  };
  const mergeDown = () => {
    const index = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
    if (index <= 0) {
      say('There is no layer below to combine with.');
      return;
    }
    mutateDoc((d) => {
      const i = d.layers.findIndex((l) => l.id === d.activeLayerId);
      const above = d.layers[i];
      const below = d.layers[i - 1];
      below.objects = [...below.objects, ...above.objects];
      d.layers.splice(i, 1);
      d.activeLayerId = below.id;
    });
    setSelectedIds([]);
    say('Layers combined.');
  };
  const toggleLayerVisible = (id: string) => {
    mutateDoc((d) => {
      const layer = d.layers.find((l) => l.id === id);
      if (layer) layer.visible = !layer.visible;
    });
  };
  const clearLayer = () => {
    if (active.objects.length === 0) return;
    if (!window.confirm(`Clear all ${active.objects.length} marks on “${active.name}”?`)) return;
    mutateDoc((d) => {
      activeLayer(d).objects = [];
    });
    setSelectedIds([]);
  };
  const clearPage = () => {
    if (!window.confirm('Clear the whole page? Every layer is cleared.')) return;
    mutateDoc((d) => {
      d.layers.forEach((l) => { l.objects = []; });
    });
    setSelectedIds([]);
  };
  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    mutateDoc((d) => {
      const layer = activeLayer(d);
      layer.objects = layer.objects.filter((o) => !selectedIds.includes(o.id));
    });
    setSelectedIds([]);
  };
  const duplicateSelected = () => {
    if (selectedIds.length === 0) return;
    const obj = active.objects.find((o) => o.id === selectedIds[0]);
    if (!obj) return;
    const copy = translateObject({ ...JSON.parse(JSON.stringify(obj)) as CanvasObject, id: newCanvasId('cp') }, 24, 24);
    mutateDoc((d) => {
      activeLayer(d).objects.push(copy);
    });
    setSelectedIds([copy.id]);
  };

  // ------------------------------------------------------------------ page
  const setPagePreset = (width: number, height: number) => {
    mutateDoc((d) => {
      d.width = width;
      d.height = height;
      d.baselineHeight = height;
    });
  };
  const setPageSize = (width: number, height: number) => {
    mutateDoc((d) => {
      d.width = Math.max(320, Math.min(2400, Math.round(width) || d.width));
      d.baselineHeight = Math.max(320, Math.min(4000, Math.round(height) || d.baselineHeight));
      d.height = Math.max(d.baselineHeight, d.height);
    });
  };
  const setPaper = (paper: CanvasPaper) => {
    mutateDoc((d) => {
      d.paper = paper;
    });
  };
  const addPageSpace = () => {
    mutateDoc((d) => {
      d.height = Math.min(12000, d.height + 320);
    });
  };

  // ------------------------------------------------------------------ swatches
  const addSwatch = () => {
    if (customSwatches.some((c) => c.toLowerCase() === color.toLowerCase())) {
      say('That colour is already in your swatches.');
      return;
    }
    const next = [...customSwatches, color];
    setCustomSwatches(next);
    try {
      localStorage.setItem(SWATCH_KEY, JSON.stringify(next));
    } catch {
      // ignore storage limits
    }
    setSwatchOpen(false);
    say('Colour saved to your swatches.');
  };
  const removeSwatch = (hex: string) => {
    const next = customSwatches.filter((c) => c !== hex);
    setCustomSwatches(next);
    try {
      localStorage.setItem(SWATCH_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // ------------------------------------------------------------------ save / keys
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const preview = await renderDocToDataUrl(doc, 1400);
      onSave(cloneDoc(doc), preview);
      onClose();
    } catch {
      setSaving(false);
      say('Could not save the drawing. Try again.');
    }
  };

  const goBack = () => {
    const dirty = JSON.stringify(docRef.current) !== initialSnapshot.current;
    if (dirty && !window.confirm('Leave without saving this drawing?')) return;
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (typing) return;
      if (e.key === 'Escape') {
        if (textDraft) setTextDraft(null);
        else if (selectedIds.length) setSelectedIds([]);
        else if (panel) setPanel(null);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length) {
        e.preventDefault();
        deleteSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textDraft, selectedIds, panel]);

  const swatches = [...DEFAULT_SWATCHES, ...customSwatches];
  const toolHint: Record<Tool, string> = {
    brush: brush === 'eraser' ? 'Eraser — swipe over marks to remove them' : `${BRUSH_OPTIONS.find((b) => b.id === brush)?.label} · ${size}px · ${Math.round(opacity * 100)}%`,
    shape: `${SHAPE_OPTIONS.find((s) => s.id === shapeKind)?.label} — drag on the page`,
    text: 'Tap the page to add text',
    select: selectedIds.length ? 'Drag to move · drag the corner dot to resize' : 'Tap a mark to select it · double-tap text to edit',
    selectRect: 'Drag a rectangle to select marks inside it',
    selectLasso: 'Draw a freehand loop to select marks inside it',
    bucket: 'Tap a colour area to fill it with the current colour',
    picker: 'Tap the page to pick its colour',
  };
  const currentFonts = [...CANVAS_FONTS, ...customFonts.map((f) => ({ id: f.family, label: f.name, css: `'${f.family}', sans-serif` }))];

  return (
    <div className="ce-overlay" role="dialog" aria-modal="true" aria-label="Drawing page editor">
      <header className="ce-top">
        <button type="button" className="ce-icon-btn" onClick={goBack} aria-label="Back" title="Back"><ArrowLeft size={19} /></button>
        <div className="ce-heading">
          <strong>{title?.trim() || 'Drawing'}</strong>
          <span>{doc.width} × {doc.height}px · {active.name}{doc.height > doc.baselineHeight ? ' · grew with content' : ''}</span>
        </div>
        <div className="ce-top-actions">
          <button type="button" className="ce-icon-btn" onClick={undo} disabled={historyRef.current.past.length === 0} aria-label="Undo" title="Undo"><Undo2 size={18} /></button>
          <button type="button" className="ce-icon-btn" onClick={redo} disabled={historyRef.current.future.length === 0} aria-label="Redo" title="Redo"><Redo2 size={18} /></button>
          <button type="button" className="ce-save-btn" onClick={() => void save()} disabled={saving}><Save size={16} /> {saving ? 'Saving…' : 'Save'}</button>
        </div>
      </header>

      <div className="ce-floatbar" style={{ left: floatPos.x, top: floatPos.y }}>
        <div className="ce-float-handle" onPointerDown={startFloatDrag} title="Drag to move toolbar">⋮⋮</div>
      <div className="ce-toolbar" role="toolbar" aria-label="Drawing tools">
        <button type="button" className={`ce-tool-btn ${tool === 'brush' ? 'is-active' : ''}`} onClick={() => { setTool('brush'); setPanel(panel === 'brush' ? null : 'brush'); }}><PenTool size={17} /><span>Brushes</span></button>
        <button type="button" className={`ce-tool-btn ${tool === 'shape' ? 'is-active' : ''}`} onClick={() => { setTool('shape'); setPanel(panel === 'shapes' ? null : 'shapes'); }}><Shapes size={17} /><span>Shapes</span></button>
        <button type="button" className={`ce-tool-btn ${tool === 'text' ? 'is-active' : ''}`} onClick={() => { setTool('text'); setPanel(panel === 'text' ? null : 'text'); }}><Type size={17} /><span>Text</span></button>
        <button type="button" className={`ce-tool-btn ${panel === 'image' ? 'is-active' : ''}`} onClick={() => setPanel(panel === 'image' ? null : 'image')}><ImagePlus size={17} /><span>Photo</span></button>
        <button type="button" className={`ce-tool-btn ${tool === 'select' ? 'is-active' : ''}`} onClick={() => { setTool('select'); setPanel(null); }}><Move size={17} /><span>Move</span></button>
        <button type="button" className={`ce-tool-btn ${tool === 'selectRect' ? 'is-active' : ''}`} onClick={() => { setTool('selectRect'); setPanel(null); }}><BoxSelect size={17} /><span>Rect select</span></button>
        <button type="button" className={`ce-tool-btn ${tool === 'selectLasso' ? 'is-active' : ''}`} onClick={() => { setTool('selectLasso'); setPanel(null); }}><Lasso size={17} /><span>Lasso</span></button>
        <button type="button" className={`ce-tool-btn ${tool === 'bucket' ? 'is-active' : ''}`} onClick={() => { setTool('bucket'); setPanel(null); }}><PaintBucket size={17} /><span>Bucket</span></button>
        <button type="button" className={`ce-tool-btn ${tool === 'picker' ? 'is-active' : ''}`} onClick={() => { setTool('picker'); setPanel(null); }}><Pipette size={17} /><span>Pick</span></button>
        <button type="button" className={`ce-tool-btn ${panel === 'layers' ? 'is-active' : ''}`} onClick={() => setPanel(panel === 'layers' ? null : 'layers')}><Layers size={17} /><span>Layers</span></button>
        <button type="button" className={`ce-tool-btn ${panel === 'page' ? 'is-active' : ''}`} onClick={() => setPanel(panel === 'page' ? null : 'page')}><Type size={17} /><span>Page</span></button>
        <button type="button" className={`ce-tool-btn ${panel === 'color' ? 'is-active' : ''}`} onClick={() => setPanel(panel === 'color' ? null : 'color')}><Palette size={17} /><span>Colour</span></button>
      </div>

      {panel && (
        <div className={`ce-panel ce-panel-${panel}`}>
          {panel === 'brush' && (
            <>
              <div className="ce-brushes">
                {BRUSH_OPTIONS.map((b) => {
                  const Icon = BRUSH_ICONS[b.id];
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`ce-brush ${tool === 'brush' && brush === b.id ? 'is-active' : ''}`}
                      onClick={() => { setTool('brush'); setBrush(b.id); }}
                      title={b.hint}
                      aria-pressed={tool === 'brush' && brush === b.id}
                    >
                      <span className="ce-brush-icon" style={{ color: b.id === 'eraser' ? 'var(--text-2)' : color }}><Icon size={20} /></span>
                      <span>{b.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="ce-sliders">
                <label><span>{tool === 'shape' ? 'Line width' : 'Size'} <em>{size}px</em></span><input type="range" min={1} max={60} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
                <label><span>Opacity <em>{Math.round(opacity * 100)}%</em></span><input type="range" min={0.05} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /></label>
                <label><span>Velocity <em>{Math.round(velocity * 100)}%</em></span><input type="range" min={0} max={1} step={0.05} value={velocity} onChange={(e) => setVelocity(Number(e.target.value))} /></label>
              </div>
              <div className="ce-quick-row">
                <div className="ce-swatches">
                  {swatches.slice(0, 10).map((c) => (
                    <button key={c} type="button" className={`ce-swatch ${color.toLowerCase() === c.toLowerCase() ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`} />
                  ))}
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearLayer} disabled={active.objects.length === 0}><Trash2 size={14} /> Clear layer</button>
                                 {selectedIds.length > 0 && (
                  <>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={duplicateSelected}>Copy</button>
                    <button type="button" className="btn btn-danger-ghost btn-sm" onClick={deleteSelected}>Delete mark</button>
                  </>
                )}
              </div>
            </>
          )}

          {panel === 'shapes' && (
            <>
              <div className="ce-shape-grid">
                {SHAPE_OPTIONS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`ce-shape ${shapeKind === s.id ? 'is-active' : ''}`}
                    onClick={() => { setShapeKind(s.id); setTool('shape'); setPanel(null); }}
                    title={s.label}
                    aria-pressed={shapeKind === s.id}
                  >
                    <ShapeThumb kind={s.id} />
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
              <div className="ce-quick-row">
                <label className="ce-check"><input type="checkbox" checked={shapeFill} onChange={(e) => setShapeFill(e.target.checked)} /> <span>Fill shape (soft colour)</span></label>
                <label className="ce-inline-range"><span>Line width <em>{size}px</em></span><input type="range" min={1} max={40} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
              </div>
            </>
          )}

          {panel === 'text' && (
            <div className="ce-text-panel">
              <p className="ce-hint">Pick a font and size, then tap the page where the text should start. Use Move and double-tap any text to change it.</p>
              <div className="ce-field-row">
                <label><span>Font</span><select className="field" value={textFont} onChange={(e) => setTextFont(e.target.value)}>{currentFonts.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
                <label><span>Size</span><input type="number" min={10} max={220} className="field ce-num" value={textSize} onChange={(e) => setTextSize(Math.max(10, Math.min(220, Number(e.target.value) || 34)))} /></label>
                <button type="button" className={`ce-toggle ${textBold ? 'is-active' : ''}`} onClick={() => setTextBold((v) => !v)}><strong>B</strong></button>
                <button type="button" className={`ce-toggle ${textItalic ? 'is-active' : ''}`} onClick={() => setTextItalic((v) => !v)}><em>I</em></button>
              </div>
            </div>
          )}

          {panel === 'image' && (
            <div className="ce-image-panel">
              <p className="ce-hint">Photos go on the active layer. After adding, use <strong>Move</strong> to drag or resize them. You can also put a photo on its own layer.</p>
              <div className="ce-quick-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => fileRef.current?.click()}><ImagePlus size={15} /> Import photo</button>
              </div>
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void onPickImage(e.target.files)} />
            </div>
          )}

          {panel === 'layers' && (
            <div className="ce-layers-panel">
              <div className="ce-layers-head">
                <strong><Layers size={15} /> Layers <em>top layer first</em></strong>
                <div className="ce-quick-row">
                  <button type="button" className="btn btn-soft btn-sm" onClick={addLayer}><Plus size={14} /> Add layer</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveLayer(1)} disabled={layerIndex >= doc.layers.length - 1} title="Move layer up (in front)"><ArrowUp size={14} /> Up</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveLayer(-1)} disabled={layerIndex <= 0} title="Move layer down (behind)"><ArrowDown size={14} /> Down</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={mergeDown} disabled={layerIndex <= 0}><Merge size={14} /> Combine below</button>
                  <button type="button" className="btn btn-danger-ghost btn-sm" onClick={deleteLayer} disabled={doc.layers.length <= 1}><Trash2 size={14} /> Delete</button>
                </div>
              </div>
              <ul className="ce-layer-list">
                {[...doc.layers].reverse().map((layer) => {
                  const isActive = layer.id === doc.activeLayerId;
                  return (
                    <li key={layer.id} className={`ce-layer-row ${isActive ? 'is-active' : ''}`}>
                      <button type="button" className="ce-layer-eye" onClick={() => toggleLayerVisible(layer.id)} aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`} title={layer.visible ? 'Hide layer' : 'Show layer'}>
                        {layer.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                      </button>
                      <button
                        type="button"
                        className="ce-layer-name"
                        onClick={() => { mutateDoc((d) => { d.activeLayerId = layer.id; }); setSelectedIds([]); }}
                        onDoubleClick={() => {
                          const name = window.prompt('Layer name', layer.name);
                          if (name && name.trim()) mutateDoc((d) => { const l = d.layers.find((x) => x.id === layer.id); if (l) l.name = name.trim().slice(0, 40); });
                        }}
                        title="Tap to select · double-tap to rename"
                      >
                        <strong>{layer.name}</strong>
                        <span>{layer.objects.length} {layer.objects.length === 1 ? 'mark' : 'marks'}</span>
                      </button>
                      {isActive && <span className="ce-layer-badge">Drawing here</span>}
                    </li>
                  );
                })}
              </ul>
              <div className="ce-quick-row">
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearLayer}><Trash2 size={14} /> Clear active layer</button>
                <button type="button" className="btn btn-danger-ghost btn-sm" onClick={clearPage}><Trash2 size={14} /> Clear whole page</button>
              </div>
            </div>
          )}

          {panel === 'page' && (
            <div className="ce-page-panel">
              <div className="ce-page-cols">
                <div>
                  <span className="ce-label">Page size</span>
                  <div className="ce-page-presets">
                    {PAGE_PRESETS.map((p) => (
                      <button key={p.id} type="button" className={`ce-chip-btn ${doc.width === p.width && doc.baselineHeight === p.height ? 'is-active' : ''}`} onClick={() => setPagePreset(p.width, p.height)}>{p.label}</button>
                    ))}
                  </div>
                  <div className="ce-field-row">
                    <label><span>Width</span><input type="number" min={320} max={2400} className="field ce-num" value={doc.width} onChange={(e) => setPageSize(Number(e.target.value), doc.baselineHeight)} /></label>
                    <label><span>Min height</span><input type="number" min={320} max={4000} className="field ce-num" value={doc.baselineHeight} onChange={(e) => setPageSize(doc.width, Number(e.target.value))} /></label>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={addPageSpace}><Plus size={14} /> Add space</button>
                  </div>
                  <p className="ce-hint">The page grows longer by itself when you write near the bottom, like one long note. Current height: {doc.height}px.</p>
                </div>
                <div>
                  <span className="ce-label">Paper</span>
                  <div className="ce-paper-grid">
                    {PAPER_OPTIONS.map((p) => (
                      <button key={p.id} type="button" className={`ce-paper-opt ${doc.paper === p.id ? 'is-active' : ''}`} onClick={() => setPaper(p.id)}>
                        <span className={`ce-paper-swatch paper-${p.id}`} />
                        <span>{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {panel === 'color' && (
            <div className="ce-color-panel">
              <div className="ce-color-main">
                <div className="ce-swatches ce-swatches-big">
                  {swatches.map((c) => {
                    const custom = customSwatches.includes(c);
                    return (
                      <span key={c} className={`ce-swatch-wrap ${custom ? 'is-custom' : ''}`}>
                        <button type="button" className={`ce-swatch ${color.toLowerCase() === c.toLowerCase() ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`} />
                        {custom && (
                          <button type="button" className="ce-swatch-del" onClick={() => removeSwatch(c)} aria-label={`Delete custom swatch ${c}`} title="Delete swatch"><X size={10} /></button>
                        )}
                      </span>
                    );
                  })}
                  <button type="button" className="ce-swatch ce-swatch-add" onClick={() => setSwatchOpen((v) => !v)} aria-label="Add a custom colour" title="Add a custom colour"><Plus size={15} /></button>
                </div>
                <div className="ce-quick-row">
                  <span className="ce-current-color"><i style={{ background: color }} /> {color}</span>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setSwatchOpen((v) => !v)}><Palette size={14} /> Colour wheel</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={addSwatch}><Check size={14} /> Save current colour</button>
                </div>
              </div>
              {swatchOpen && (
                <div className="ce-wheel-pop">
                  <ColorWheel value={color} onChange={setColor} />
                  <div className="ce-wheel-actions">
                    <span className="ce-current-color"><i style={{ background: color }} /> {color}</span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={addSwatch}><Plus size={14} /> Add to swatches</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSwatchOpen(false)}>Close</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      </div>

      <div className="ce-viewport">
        <div className={`ce-page paper-${doc.paper}`} style={{ maxWidth: `${doc.width}px` }}>
          <canvas
            ref={canvasRef}
            width={doc.width}
            height={doc.height}
            style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'none', cursor: tool === 'select' ? 'move' : tool === 'picker' ? 'copy' : 'crosshair' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={onDoubleClick}
            aria-label="Drawing page"
          />
        </div>
      </div>

      <footer className="ce-foot">
        <span className="ce-foot-hint">{toolHint[tool]}{tool === 'brush' ? ` · ${status || 'ready'}` : ''}</span>
        <span className="ce-foot-keys">Undo Ctrl+Z · Move tool drags marks · Arrow keys not needed</span>
      </footer>

      {textDraft && (
        <div className="ce-text-dialog" role="dialog" aria-label="Add text">
          <div className="ce-text-dialog-head">
            <strong><Type size={16} /> {textDraft.editId ? 'Edit text' : 'Add text'}</strong>
            <button type="button" className="icon-btn" onClick={() => setTextDraft(null)} aria-label="Close text box"><X size={16} /></button>
          </div>
          <textarea
            autoFocus
            className="field ce-text-input"
            rows={3}
            value={textDraft.text}
            placeholder="Type or paste your text here…"
            onChange={(e) => setTextDraft({ ...textDraft, text: e.target.value })}
            style={{ fontFamily: canvasFontCss(textDraft.font) }}
          />
          <div className="ce-field-row">
            <label><span>Font</span>
              <select className="field" value={textDraft.font} onChange={(e) => setTextDraft({ ...textDraft, font: e.target.value })}>
                {currentFonts.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </label>
            <label><span>Size</span>
              <input type="number" min={10} max={220} className="field ce-num" value={textDraft.size} onChange={(e) => setTextDraft({ ...textDraft, size: Math.max(10, Math.min(220, Number(e.target.value) || 32)) })} />
            </label>
            <label><span>Colour</span>
              <input type="color" className="ce-color-input" value={textDraft.color} onChange={(e) => setTextDraft({ ...textDraft, color: e.target.value })} />
            </label>
          </div>
          <div className="ce-field-row">
            <button type="button" className={`ce-toggle ${textDraft.bold ? 'is-active' : ''}`} onClick={() => setTextDraft({ ...textDraft, bold: !textDraft.bold })}><strong>B</strong></button>
            <button type="button" className={`ce-toggle ${textDraft.italic ? 'is-active' : ''}`} onClick={() => setTextDraft({ ...textDraft, italic: !textDraft.italic })}><em>I</em></button>
            <div className="ce-dialog-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTextDraft(null)}>Cancel</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={commitText}><Check size={14} /> {textDraft.editId ? 'Update text' : 'Place text'}</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="ce-toast" role="status">{toast}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

/** Read an image file and shrink it so diary storage stays small. */
export async function readImageFile(file: File, maxDim = 1600, jpegQuality = 0.86): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read'));
    reader.readAsDataURL(file);
  });
  const img = await loadImage(raw);
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  if (scale >= 1 && file.size < 900_000) return raw;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return raw;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const keepAlpha = file.type === 'image/png';
  return keepAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', jpegQuality);
}

export { paintCanvasObject, paintPaper };
