import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Eye,
  FileText,
  ImagePlus,
  Lock,
  MoreVertical,
  Palette,
  Pencil,
  PenTool,
  Sigma,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type { Attachment, DiaryCanvasDoc, DiaryEntry, DiaryFont, DiaryFontFile, DiaryStyle } from '../types';
import { dateKey, parseKey, prettyDay } from '../lib/date';
import { DIARY_FONT_CSS, DIARY_FONT_LABEL } from '../lib/diaryFonts';
import { DiaryMarkdown } from './DiaryMarkdown';
import { Modal } from './Modal';
import { DiaryCanvasEditor, readImageFile } from './DiaryCanvasEditor';
import { docFromImage } from '../lib/canvasDoc';
import { renderPdfAllPages, renderPdfPageToImage } from '../lib/pdf';

const FONTS: DiaryFont[] = ['sans', 'serif', 'mono', 'hand'];
const STYLES: { id: DiaryStyle; label: string }[] = [
  { id: 'card', label: 'Paper card' },
  { id: 'lined', label: 'Lined page' },
  { id: 'plain', label: 'Plain' },
  { id: 'sticker', label: 'Dashed' },
];
const COLORS = ['#1b2033', '#3a55d9', '#0b8261', '#be3873', '#b8730b', '#6346e6', '#0ea5b7', '#c2410c'];
const BG_COLORS = ['', '#fffdf8', '#fef3c7', '#dbeafe', '#dcfce7', '#fce7f3', '#ede9fe', '#fee2e2', '#e0f2fe', '#f1f5f9', '#1f2937'];

type Menu = 'format' | 'insert' | 'page' | 'more' | null;

interface DiaryEntryViewProps {
  entry: DiaryEntry;
  customFonts: DiaryFontFile[];
  onPatch: (patch: Partial<DiaryEntry>) => void;
  onDelete: () => void;
  onImportFont: (file: File) => Promise<void>;
  onDeleteFont: (id: string) => void;
  notify: (message: string, tone?: 'default' | 'success' | 'warning') => void;
  onClose: () => void;
}

const fontStack = (entry: DiaryEntry) =>
  entry.customFont ? `'${entry.customFont}', ${DIARY_FONT_CSS[entry.font]}` : DIARY_FONT_CSS[entry.font];

/**
 * Full-screen diary page. It opens in preview mode. Text entries switch to a
 * full-height editor when Edit is pressed and back to preview when Preview is
 * pressed. Drawing entries open the layered canvas editor.
 */
export function DiaryEntryView({ entry, customFonts, onPatch, onDelete, onImportFont, onDeleteFont, notify, onClose }: DiaryEntryViewProps) {
  const kind = entry.kind ?? (entry.canvas ? 'drawing' : 'text');
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [menu, setMenu] = useState<Menu>(null);
  const [tagDraft, setTagDraft] = useState((entry.tags ?? []).join(', '));
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [annotateDoc, setAnnotateDoc] = useState<DiaryCanvasDoc | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const attachRef = useRef<HTMLInputElement>(null);
  const bgRef = useRef<HTMLInputElement>(null);
  const fontRef = useRef<HTMLInputElement>(null);
  const [busyImage, setBusyImage] = useState(false);
  const [fileViewer, setFileViewer] = useState<Attachment | null>(null);
  const [pdfPages, setPdfPages] = useState<string[]>([]);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [annotatePage, setAnnotatePage] = useState(0);
  const [annotateSource, setAnnotateSource] = useState<Attachment | null>(null);

  const textColor = entry.color === '#ffffff' ? '#1b2033' : entry.color;
  const selectedFontValue = entry.customFont ? `custom:${entry.customFont}` : entry.font;
  const inlineIds = new Set<string>();
  for (const m of entry.content.matchAll(/tempo-img:([^)\s]+)/g)) inlineIds.add(m[1]);
  const extraImages = entry.images.filter((img) => !inlineIds.has(img.id));

  // Open the canvas straight away for a new drawing page.
  useEffect(() => {
    if (kind === 'drawing' && !entry.drawing && !entry.canvas) setCanvasOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !canvasOpen && !menu) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canvasOpen, menu, onClose]);

  const insertAtCursor = (snippet: string, cursorOffset?: number) => {
    const ta = textareaRef.current;
    const content = entry.content;
    const start = ta?.selectionStart ?? content.length;
    const end = ta?.selectionEnd ?? start;
    const next = content.slice(0, start) + snippet + content.slice(end);
    onPatch({ content: next });
    window.requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      const pos = start + (cursorOffset ?? snippet.length);
      ta.setSelectionRange(pos, pos);
    });
  };

  /** Wrap the selected text (or a placeholder) with the diary font token. */
  const wrapFont = (fontValue: string) => {
    const ta = textareaRef.current;
    const content = entry.content;
    const start = ta?.selectionStart ?? content.length;
    const end = ta?.selectionEnd ?? start;
    const selected = content.slice(start, end) || 'your text';
    const wrapped = `[[font:${fontValue}|${selected}]]`;
    onPatch({ content: content.slice(0, start) + wrapped + content.slice(end) });
    window.requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      const inner = start + `[[font:${fontValue}|`.length;
      ta.setSelectionRange(inner, inner + selected.length);
    });
  };

  const onInlineImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusyImage(true);
    const nextImages = [...entry.images];
    let content = entry.content;
    let inserted = 0;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await readImageFile(file, 1400);
        const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        nextImages.push({ id, name: file.name, dataUrl });
        const snippet = `\n![${file.name.replace(/[\]\n]/g, ' ').slice(0, 60)}](tempo-img:${id})\n`;
        const ta = textareaRef.current;
        const pos = ta?.selectionStart ?? content.length;
        content = content.slice(0, pos) + snippet + content.slice(pos);
        inserted += 1;
      } catch {
        notify(`Could not read ${file.name}`, 'warning');
      }
    }
    if (inserted > 0) {
      onPatch({ images: nextImages, content });
      notify(inserted === 1 ? 'Picture placed between your lines' : `${inserted} pictures placed in the text`, 'success');
    }
    setBusyImage(false);
    if (imageRef.current) imageRef.current.value = '';
  };

  const onAttach = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next = [...(entry.attachments ?? [])];
    for (const file of Array.from(files)) {
      let dataUrl = '';
      if (file.size > 2_000_000) {
        const ok = window.confirm(`${file.name} is large (${(file.size / 1_000_000).toFixed(1)} MB). Attach it anyway?`);
        if (!ok) continue;
      }
      try {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('read failed'));
          reader.readAsDataURL(file);
        });
        next.push({ id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: file.name, type: file.type || 'application/octet-stream', dataUrl });
      } catch {
        notify(`Could not read ${file.name}`, 'warning');
      }
    }
    onPatch({ attachments: next });
    if (attachRef.current) attachRef.current.value = '';
  };

  const openFileViewer = async (file: Attachment) => {
    setFileViewer(file);
    setPdfPages([]);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      setPdfLoading(true);
      try {
        const rendered = await renderPdfAllPages(file.dataUrl, 1.5);
        setPdfPages(rendered.pages);
      } catch {
        notify(`Could not open ${file.name}`, 'warning');
      } finally {
        setPdfLoading(false);
      }
    }
  };

  const annotateAttachment = async (att: Attachment, pageIndex = 0) => {
    const isPdf = att.type === 'application/pdf' || att.name.toLowerCase().endsWith('.pdf');
    const isImage = att.type.startsWith('image/');
    if (!isPdf && !isImage) {
      notify('Only photos and PDFs can be annotated', 'warning');
      return;
    }
    try {
      let dataUrl = att.dataUrl;
      let width = 0;
      let height = 0;
      if (isPdf) {
        // Render the page the user chose, so every page can be annotated on its own.
        const rendered = await renderPdfPageToImage(att.dataUrl, pageIndex, 1.5);
        dataUrl = rendered.dataUrl;
        width = rendered.width;
        height = rendered.height;
      } else {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('load failed'));
          img.src = att.dataUrl;
        });
        width = img.naturalWidth;
        height = img.naturalHeight;
      }
      const doc = docFromImage(dataUrl, Math.max(320, width || 1000), Math.max(320, height || 640));
      setAnnotateDoc(doc);
      setAnnotatePage(pageIndex);
      setAnnotateSource(att);
      setCanvasOpen(true);
    } catch {
      notify(`Could not open ${att.name} for annotation`, 'warning');
    }
  };

  const onBackground = async (file: File | null) => {
    if (!file) return;
    if (!file.type.includes('png')) {
      notify('Use a PNG image for the background', 'warning');
      return;
    }
    if (file.size > 2_500_000) {
      notify('Background image is too large. Use under 2.5 MB.', 'warning');
      return;
    }
    try {
      const dataUrl = await readImageFile(file, 1800);
      onPatch({ background: dataUrl });
      notify('Page background updated', 'success');
    } catch {
      notify('Could not read the background image', 'warning');
    }
    if (bgRef.current) bgRef.current.value = '';
  };

  const paperStyle = {
    fontFamily: fontStack(entry),
    fontSize: `${entry.fontSize ?? 17}px`,
    color: textColor,
    '--diary-color': entry.color,
    backgroundColor: entry.bgColor || undefined,
    backgroundImage: entry.background ? `url(${entry.background})` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  } as CSSProperties;

  const menuPanel = menu && (
    <div className="diary-fs-menu" role="menu">
      {menu === 'format' && (
        <div className="diary-fs-menu-body">
          <div className="diary-fs-menu-head"><strong><Type size={15} /> Text & page style</strong><button type="button" className="icon-btn" onClick={() => setMenu(null)} aria-label="Close"><X size={15} /></button></div>
          <label className="form-field">
            <span>Entry font</span>
            <select
              className="field"
              value={selectedFontValue}
              onChange={(e) => {
                const value = e.target.value;
                if (value.startsWith('custom:')) onPatch({ customFont: value.slice(7) });
                else onPatch({ font: value as DiaryFont, customFont: undefined });
              }}
            >
              {FONTS.map((f) => <option key={f} value={f}>{DIARY_FONT_LABEL[f]}</option>)}
              {customFonts.length > 0 && (
                <optgroup label="Imported fonts">
                  {customFonts.map((f) => <option key={f.id} value={`custom:${f.family}`}>{f.name}</option>)}
                </optgroup>
              )}
            </select>
          </label>
          <label className="form-field">
            <span>Text size <em>{entry.fontSize ?? 17}px</em></span>
            <input type="range" min={12} max={34} value={entry.fontSize ?? 17} onChange={(e) => onPatch({ fontSize: Number(e.target.value) })} />
          </label>
          <div className="form-field">
            <span>Background colour</span>
            <div className="color-row diary-bg-colors">
              {BG_COLORS.map((c) => (
                <button
                  key={c || 'default'}
                  type="button"
                  className={`color-swatch diary-bg-swatch ${(entry.bgColor ?? '') === c ? 'is-active' : ''}`}
                  style={{ background: c || 'var(--surface, #fff)' }}
                  onClick={() => onPatch({ bgColor: c || undefined })}
                  aria-label={c ? `Background colour ${c}` : 'Default background'}
                >{c === '' ? '∅' : ''}</button>
              ))}
              <input type="color" className="diary-color-input" value={entry.bgColor || '#fffdf8'} onChange={(e) => onPatch({ bgColor: e.target.value })} aria-label="Custom background colour" />
            </div>
          </div>
          <div className="form-field">
            <span>Text colour</span>
            <div className="color-row diary-colors">
              {COLORS.map((c) => (
                <button key={c} type="button" className={`color-swatch ${entry.color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => onPatch({ color: c })} aria-label={`Text colour ${c}`} />
              ))}
              <input type="color" className="diary-color-input" value={textColor} onChange={(e) => onPatch({ color: e.target.value })} aria-label="Custom text colour" />
            </div>
          </div>
          <label className="form-field">
            <span>Page style</span>
            <select className="field" value={entry.style} onChange={(e) => onPatch({ style: e.target.value as DiaryStyle })}>
              {STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label className="form-field">
            <span>Tags <em>separate with commas</em></span>
            <input
              className="field"
              value={tagDraft}
              placeholder="ideas, work, family"
              onChange={(e) => setTagDraft(e.target.value)}
              onBlur={() => {
                const tags = tagDraft.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean).filter((t, i, arr) => arr.indexOf(t) === i);
                onPatch({ tags: tags.length > 0 ? tags : undefined });
              }}
            />
          </label>
          <div className="diary-font-token">
            <span className="diary-fs-label">Font for a text portion</span>
            <p>Select some text in the editor, then pick a font. Tempo wraps it as <code>[[font:serif|your text]]</code>. You can also type that token by hand, and it works around inline math: <code>[[font:mono|$x^2$]]</code>.</p>
            <div className="diary-font-buttons">
              {FONTS.map((f) => (
                <button key={f} type="button" className="btn btn-ghost btn-sm" onClick={() => wrapFont(f)} style={{ fontFamily: DIARY_FONT_CSS[f] }}>{DIARY_FONT_LABEL[f]}</button>
              ))}
              {customFonts.map((f) => (
                <button key={f.id} type="button" className="btn btn-ghost btn-sm" onClick={() => wrapFont(f.family)} style={{ fontFamily: `'${f.family}', sans-serif` }}>{f.name}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {menu === 'insert' && (
        <div className="diary-fs-menu-body">
          <div className="diary-fs-menu-head"><strong><Sigma size={15} /> Insert</strong><button type="button" className="icon-btn" onClick={() => setMenu(null)} aria-label="Close"><X size={15} /></button></div>
          <div className="diary-insert-grid">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { insertAtCursor('$x^2$', 1); setMenu(null); }}><Sigma size={14} /> Inline math</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { insertAtCursor('\n$$\n\\frac{a}{b}\n$$\n'); setMenu(null); }}><Sigma size={14} /> Equation block</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { insertAtCursor('**bold**', 2); setMenu(null); }}><strong>B</strong> Bold</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { insertAtCursor('*italic*', 1); setMenu(null); }}><em>I</em> Italic</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { insertAtCursor('\n## Heading\n'); setMenu(null); }}>Heading</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { insertAtCursor('\n---\n'); setMenu(null); }}>Divider</button>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => imageRef.current?.click()} disabled={busyImage}><ImagePlus size={14} /> {busyImage ? 'Adding…' : 'Picture between lines'}</button>
          </div>
          <p className="diary-fs-hint">The picture is placed exactly where the cursor is. The same line <code>![name](tempo-img:ID)</code> also works when typed by hand.</p>
        </div>
      )}

      {menu === 'page' && (
        <div className="diary-fs-menu-body">
          <div className="diary-fs-menu-head"><strong><FileText size={15} /> Page & font files</strong><button type="button" className="icon-btn" onClick={() => setMenu(null)} aria-label="Close"><X size={15} /></button></div>
          <div className="form-row-2">
            <label className="form-field">
              <span>Date</span>
              <input type="date" className="field" value={entry.date} onChange={(e) => onPatch({ date: e.target.value || dateKey() })} />
            </label>
            <label className="form-field">
              <span>Title</span>
              <input className="field" value={entry.title} onChange={(e) => onPatch({ title: e.target.value })} placeholder="Give this day a name" maxLength={80} />
            </label>
          </div>
          <div className="diary-tools diary-tools-3">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => bgRef.current?.click()}><Upload size={14} /> Background PNG</button>
            {entry.background && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onPatch({ background: undefined })}><X size={14} /> Remove background</button>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => attachRef.current?.click()}><Upload size={14} /> Attach file</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => fontRef.current?.click()}><Type size={14} /> Import font</button>
          </div>
          <input ref={bgRef} type="file" accept="image/png" hidden onChange={(e) => void onBackground(e.target.files?.[0] ?? null)} />
          <input ref={attachRef} type="file" multiple hidden onChange={(e) => void onAttach(e.target.files)} />
          <input ref={fontRef} type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImportFont(f); if (fontRef.current) fontRef.current.value = ''; }} />
          {(entry.attachments ?? []).length > 0 && (
            <div className="diary-attachments">
              <span className="diary-fs-label">Attached files</span>
              {(entry.attachments ?? []).map((a) => {
                return (
                  <div key={a.id} className="diary-attachment-row">
                    <button type="button" className="link-btn diary-attachment-open" onClick={() => void openFileViewer(a)} title={`Open ${a.name}`}>{a.name}</button>
                    {a.type.startsWith('image/') && (
                      <button type="button" className="diary-file-thumb diary-file-thumb-sm" onClick={() => void openFileViewer(a)} aria-label={`Open ${a.name}`}>
                        <img src={a.thumb ?? a.dataUrl} alt={a.name} loading="lazy" decoding="async" />
                      </button>
                    )}
                    {a.type.startsWith('audio/') && <audio controls src={a.dataUrl} className="diary-inline-media" />}
                    {a.type.startsWith('video/') && (
                      <video
                        controls
                        playsInline
                        preload="metadata"
                        src={a.dataUrl}
                        className="diary-inline-media"
                        onPlay={(e) => { document.querySelectorAll('video').forEach((v) => { if (v !== e.currentTarget) v.pause(); }); }}
                        onClick={(e) => { const v = e.currentTarget; if (v.requestFullscreen) void v.requestFullscreen().catch(() => undefined); }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {customFonts.length > 0 && (
            <div className="diary-font-list">
              <span className="diary-fs-label">Imported fonts</span>
              {customFonts.map((f) => (
                <span key={f.id} className="diary-font-chip">
                  <span style={{ fontFamily: `'${f.family}', sans-serif` }}>{f.name}</span>
                  <button type="button" onClick={() => onDeleteFont(f.id)} aria-label={`Remove font ${f.name}`} title="Remove font"><X size={12} /></button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {menu === 'more' && (
        <div className="diary-fs-menu-body diary-fs-menu-narrow">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => { onPatch({ locked: !entry.locked }); setMenu(null); notify(entry.locked ? 'Entry is public again' : 'Entry locked. It now needs your PIN.', 'success'); }}
          >
            <Lock size={14} /> {entry.locked ? 'Unlock this entry' : 'Lock this private entry'}
          </button>
          {entry.locked && <p className="diary-fs-hint">Locked entries need your app PIN from Settings before they open.</p>}
          <button type="button" className="btn btn-danger-ghost btn-sm diary-fs-delete" onClick={() => { setMenu(null); onDelete(); }}><Trash2 size={14} /> Delete entry</button>
        </div>
      )}
    </div>
  );

  return (
    <div className="diary-fs" role="dialog" aria-modal="true" aria-label="Diary entry">
      <header className="diary-fs-bar">
        <button type="button" className="diary-fs-icon" onClick={onClose} aria-label="Back to diary" title="Back to diary"><ArrowLeft size={19} /></button>
        <div className="diary-fs-title">
          <strong>{entry.title.trim() || prettyDay(entry.date, { weekday: true })}</strong>
          <span>{format(parseKey(entry.date), 'EEEE, MMMM d, yyyy')} · {kind === 'drawing' ? 'Drawing page' : 'LaTeX / text page'}{mode === 'edit' ? ' · editing' : ' · preview'}</span>
        </div>
        <div className="diary-fs-actions">
          {kind === 'drawing' ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setCanvasOpen(true)}><PenTool size={15} /> Edit drawing</button>
          ) : mode === 'preview' ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setMode('edit')}><Pencil size={15} /> Edit entry</button>
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => { setMode('preview'); setMenu(null); }}><Eye size={15} /> Preview</button>
              <button type="button" className={`diary-fs-tool ${menu === 'format' ? 'is-active' : ''}`} onClick={() => setMenu(menu === 'format' ? null : 'format')}><Type size={15} /><span>Format</span></button>
              <button type="button" className={`diary-fs-tool ${menu === 'insert' ? 'is-active' : ''}`} onClick={() => setMenu(menu === 'insert' ? null : 'insert')}><Sigma size={15} /><span>Insert</span></button>
              <button type="button" className={`diary-fs-tool ${menu === 'page' ? 'is-active' : ''}`} onClick={() => setMenu(menu === 'page' ? null : 'page')}><Palette size={15} /><span>Page</span></button>
            </>
          )}
          <button type="button" className={`diary-fs-icon ${menu === 'more' ? 'is-active' : ''}`} onClick={() => setMenu(menu === 'more' ? null : 'more')} aria-label="More actions" title="More"><MoreVertical size={18} /></button>
        </div>
        {menuPanel}
      </header>

      {kind === 'drawing' ? (
        <div className="diary-fs-scroll diary-fs-drawing-scroll">
          {entry.drawing ? (
            <figure className="diary-fs-drawing">
              <img src={entry.drawing} alt={entry.title || 'Diary drawing'} />
            </figure>
          ) : (
            <div className="diary-fs-empty">
              <PenTool size={26} />
              <h3>Blank drawing page</h3>
              <button type="button" className="btn btn-primary" onClick={() => setCanvasOpen(true)}><PenTool size={16} /> Open drawing canvas</button>
            </div>
          )}
          {entry.background && <div className="diary-fs-drawing-bg" style={{ backgroundImage: `url(${entry.background})` }} />}
        </div>
      ) : mode === 'preview' ? (
        <div className="diary-fs-scroll">
          <article className={`diary-paper diary-fs-paper diary-style-${entry.style}`} style={paperStyle}>
            <header className="diary-paper-head">
              <span className="diary-paper-date">{format(parseKey(entry.date), 'EEEE, MMMM d, yyyy')}</span>
              {entry.title.trim() && <h2>{entry.title}</h2>}
            </header>
            <DiaryMarkdown text={entry.content} images={entry.images} />
            {extraImages.length > 0 && (
              <div className="diary-images">
                {extraImages.map((img) => (
                  <figure key={img.id}><img src={img.dataUrl} alt={img.name} /></figure>
                ))}
              </div>
            )}
          </article>
        </div>
      ) : (
        <div className="diary-fs-edit">
          <textarea
            ref={textareaRef}
            className="diary-code-area"
            value={entry.content}
            onChange={(e) => onPatch({ content: e.target.value })}
            placeholder={'Write clean notes and math here…\n\n# Heading\n**bold**, *italic*, - list, > quote\nInline math: $E = mc^2$\nEquation block:\n$$\n\\frac{a}{b}\n$$\n\nSelect text and use Format to give it another font.\nUse Insert to place a picture between your lines.'}
            aria-label="Diary entry editor"
            spellCheck={false}
          />
          <footer className="diary-fs-edit-foot">
            <span>{entry.content.length} characters · saved automatically</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setMode('preview'); setMenu(null); }}><Eye size={14} /> Preview page</button>
          </footer>
        </div>
      )}

      <input ref={imageRef} type="file" accept="image/*" multiple hidden onChange={(e) => void onInlineImages(e.target.files)} />

      {fileViewer && (
        <Modal title={fileViewer.name} onClose={() => { setFileViewer(null); setPdfPages([]); }} size="lg">
          <div className="diary-viewer">
            {fileViewer.type.startsWith('image/') && (
              <img src={fileViewer.dataUrl} alt={fileViewer.name} className="diary-viewer-img" />
            )}
            {fileViewer.type.startsWith('audio/') && (
              <audio controls src={fileViewer.dataUrl} style={{ width: '100%' }} />
            )}
            {fileViewer.type.startsWith('video/') && (
              <video
                controls
                playsInline
                src={fileViewer.dataUrl}
                style={{ width: '100%', maxHeight: '70vh', borderRadius: 8, background: '#000' }}
                onClick={(e) => { const v = e.currentTarget; if (v.requestFullscreen) void v.requestFullscreen().catch(() => undefined); }}
              />
            )}
            {(fileViewer.type === 'application/pdf' || fileViewer.name.toLowerCase().endsWith('.pdf')) && (
              pdfLoading ? (
                <p style={{ color: 'var(--text-3)' }}>Loading PDF…</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '70vh', overflow: 'auto' }}>
                  {pdfPages.map((page, i) => (
                    <div key={i} className="pdf-page">
                      <img src={page} alt={`Page ${i + 1}`} style={{ width: '100%', borderRadius: 6, border: '1px solid var(--border)' }} />
                      <div className="pdf-page-foot">
                        <span>Page {i + 1} of {pdfPages.length}</span>
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => { const att = fileViewer; setFileViewer(null); void annotateAttachment(att, i); }}><PenTool size={13} /> Annotate this page</button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
            {!fileViewer.type.startsWith('image/') && !fileViewer.type.startsWith('audio/') && !fileViewer.type.startsWith('video/') && !(fileViewer.type === 'application/pdf' || fileViewer.name.toLowerCase().endsWith('.pdf')) && (
              <a href={fileViewer.dataUrl} download={fileViewer.name} className="btn btn-primary">Download {fileViewer.name}</a>
            )}
            <div className="diary-viewer-actions">
              {fileViewer.type.startsWith('image/') && (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => { const att = fileViewer; setFileViewer(null); void annotateAttachment(att); }}><PenTool size={14} /> Annotate</button>
              )}
              <a href={fileViewer.dataUrl} download={fileViewer.name} className="btn btn-ghost btn-sm"><Upload size={14} /> Save</a>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                onClick={() => {
                  if (!window.confirm(`Remove ${fileViewer.name}?`)) return;
                  onPatch({ attachments: (entry.attachments ?? []).filter((x) => x.id !== fileViewer.id) });
                  setFileViewer(null);
                }}
              ><Trash2 size={14} /> Delete</button>
            </div>
          </div>
        </Modal>
      )}

      {canvasOpen && (
        <DiaryCanvasEditor
          initial={annotateDoc ?? entry.canvas}
          fallbackImage={annotateDoc ? undefined : entry.drawing}
          title={entry.title || prettyDay(entry.date)}
          customFonts={customFonts.map((f) => ({ name: f.name, family: f.family }))}
          onClose={() => { setCanvasOpen(false); setAnnotateDoc(null); setAnnotateSource(null); setAnnotatePage(0); }}
          onSave={(doc, preview) => {
            if (annotateSource) {
              const baseName = annotateSource.name.replace(/\.[^.]+$/, '');
              const isPdfSource = annotateSource.type === 'application/pdf' || annotateSource.name.toLowerCase().endsWith('.pdf');
              const pageSuffix = isPdfSource ? `-page-${annotatePage + 1}` : '';
              const next = [...(entry.attachments ?? []), { id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: `${baseName}${pageSuffix}-annotated.png`, type: 'image/png', dataUrl: preview }];
              onPatch({ attachments: next });
              setAnnotateSource(null);
              setAnnotatePage(0);
              notify(isPdfSource ? `Annotated page ${annotatePage + 1} saved to entry attachments` : 'Annotated image saved to entry attachments', 'success');
            } else {
              onPatch({ kind: 'drawing', canvas: doc, drawing: preview, style: 'plain' });
              notify('Drawing saved to your entry', 'success');
            }
            setCanvasOpen(false);
            setAnnotateDoc(null);
          }}
        />
      )}
    </div>
  );
}
