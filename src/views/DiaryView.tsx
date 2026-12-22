import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckSquare,
  Clock,
  Download,
  Eye,
  File,
  FileText,
  Film,
  Image as ImageIcon,
  Lock,
  Music,
  PenTool,
  Pencil,
  Plus,
  Search,
  Sigma,
  Trash2,
  Type,
  Upload,
  X,
  ArrowUpDown,
} from 'lucide-react';
import type { Attachment, DiaryCanvasDoc, DiaryEntry } from '../types';
import { dateKey, parseKey, prettyDay } from '../lib/date';
import { DIARY_FONT_CSS, DIARY_FONT_LABEL } from '../lib/diaryFonts';
import { buildDiaryHtml, buildDiaryMarkdown } from '../lib/diaryExport';
import { hasPin, verifyPin } from '../lib/lock';
import { useStore } from '../lib/store';
import { downloadFile } from '../lib/theme';
import { DiaryMarkdown } from '../components/DiaryMarkdown';
import { DiaryCanvasEditor } from '../components/DiaryCanvasEditor';
import { DiaryEntryView } from '../components/DiaryEntryView';
import { Modal } from '../components/Modal';
import { docFromImage } from '../lib/canvasDoc';
import { renderPdfAllPages, renderPdfPageToImage } from '../lib/pdf';

const PAGE_SIZE = 24;

type SortKey = 'date-desc' | 'date-asc' | 'created' | 'modified' | 'name';
const SORT_OPTIONS: { key: SortKey; label: string; icon: typeof ArrowDown }[] = [
  { key: 'date-desc', label: 'Newest first', icon: ArrowDown },
  { key: 'date-asc', label: 'Oldest first', icon: ArrowUp },
  { key: 'created', label: 'Date created', icon: CalendarClock },
  { key: 'modified', label: 'Date modified', icon: Clock },
  { key: 'name', label: 'Entry name', icon: Type },
];

const fontStack = (entry: DiaryEntry): string =>
  entry.customFont ? `'${entry.customFont}', ${DIARY_FONT_CSS[entry.font]}` : DIARY_FONT_CSS[entry.font];

const isDrawing = (entry: DiaryEntry): boolean => entry.kind === 'drawing' || !!entry.canvas;
const isPdfFile = (file: Attachment): boolean => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
const canAnnotateFile = (file: Attachment): boolean => file.type.startsWith('image/') || isPdfFile(file);

/** Make a small preview image so the diary grid loads fast. */
const makeThumb = (dataUrl: string, max = 640): Promise<string | undefined> =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(undefined);
      ctx.drawImage(img, 0, 0, w, h);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });

export function DiaryView() {
  const { data, addDiary, updateDiary, deleteDiary, deleteDiaries, addDiaryFont, deleteDiaryFont, addDiaryFile, deleteDiaryFile, notify } = useStore();
  const customFonts = data.diaryFonts ?? [];
  const today = dateKey();
  const [sortKey, setSortKey] = useState<SortKey>('date-desc');
  const [sortOpen, setSortOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const sorted = useMemo(() => {
    const list = [...data.diaries];
    switch (sortKey) {
      case 'date-asc':
        return list.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
      case 'created':
        return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      case 'modified':
        return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      case 'name':
        return list.sort((a, b) => (a.title || '').localeCompare(b.title || '') || b.date.localeCompare(a.date));
      default:
        return list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    }
  }, [data.diaries, sortKey]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    data.diaries.forEach((entry) => (entry.tags ?? []).forEach((tag) => set.add(tag)));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [data.diaries]);

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter((entry) => {
      if (tagFilter && !(entry.tags ?? []).includes(tagFilter)) return false;
      if (!q) return true;
      const hay = [
        entry.title,
        // Locked entries are private. Search only their title, date, tags and file names.
        entry.locked ? '' : entry.content,
        entry.date,
        prettyDay(entry.date),
        ...(entry.tags ?? []),
        ...(entry.attachments ?? []).map((a) => a.name),
        ...entry.images.map((i) => i.name),
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [sorted, query, tagFilter]);

  const onThisDay = useMemo(
    () =>
      data.diaries
        .filter((entry) => entry.date.slice(5) === today.slice(5) && entry.date.slice(0, 4) !== today.slice(0, 4))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [data.diaries, today],
  );

  const [viewingId, setViewingId] = useState<string | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [exportKind, setExportKind] = useState<'html' | 'md' | null>(null);
  const [contextMenu, setContextMenu] = useState<{ kind: 'entry' | 'file'; id: string; x: number; y: number } | null>(null);
  const pressRef = useRef<{ timer: number | null; x: number; y: number; id: string; kind: 'entry' | 'file' } | null>(null);
  const suppressClickRef = useRef(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileViewer, setFileViewer] = useState<Attachment | null>(null);
  const [pdfPages, setPdfPages] = useState<string[]>([]);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [annotateDoc, setAnnotateDoc] = useState<DiaryCanvasDoc | null>(null);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [annotateSource, setAnnotateSource] = useState<Attachment | null>(null);
  const [annotatePage, setAnnotatePage] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const viewing = viewingId ? data.diaries.find((d) => d.id === viewingId) ?? null : null;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, sortKey]);

  // Load imported font files into the browser so entries can render with them.
  useEffect(() => {
    customFonts.forEach((font) => {
      try {
        if (document.fonts.check(`16px "${font.family}"`)) return;
        const face = new FontFace(font.family, `url(${font.dataUrl})`);
        face
          .load()
          .then((loaded) => {
            document.fonts.add(loaded);
          })
          .catch(() => undefined);
      } catch {
        // A broken font file should never stop the diary from opening.
      }
    });
  }, [customFonts]);

  const clearPress = () => {
    const p = pressRef.current;
    if (p?.timer) window.clearTimeout(p.timer);
    pressRef.current = null;
  };

  useEffect(() => () => clearPress(), []);

  /** Long press with a movement check so a normal scroll never opens the menu. */
  const startPress = (e: React.PointerEvent, kind: 'entry' | 'file', id: string) => {
    if (selectMode && kind === 'entry') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a, input, audio, video')) return;
    clearPress();
    const origin = { x: e.clientX, y: e.clientY };
    const timer = window.setTimeout(() => {
      pressRef.current = null;
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 800);
      const x = Math.max(8, Math.min(origin.x, window.innerWidth - 200));
      const y = Math.max(8, Math.min(origin.y, window.innerHeight - 260));
      setContextMenu({ kind, id, x, y });
    }, 500);
    pressRef.current = { timer, x: origin.x, y: origin.y, id, kind };
  };

  const movePress = (e: React.PointerEvent) => {
    const p = pressRef.current;
    if (!p) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) clearPress();
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(file);
    });

  const createEntry = (kind: 'drawing' | 'text') => {
    setChooserOpen(false);
    const entry = addDiary({
      date: dateKey(),
      kind,
      title: '',
      content: '',
      font: kind === 'drawing' ? 'sans' : 'serif',
      color: '#1b2033',
      style: kind === 'drawing' ? 'plain' : 'card',
      images: [],
    });
    setVisibleCount((v) => Math.max(v, PAGE_SIZE));
    setViewingId(entry.id);
  };

  const patchViewing = (patch: Partial<DiaryEntry>) => {
    if (!viewing) return;
    updateDiary(viewing.id, patch);
  };

  const removeViewing = () => {
    if (!viewing) return;
    if (!window.confirm(`Delete the diary entry “${viewing.title || prettyDay(viewing.date)}”?`)) return;
    deleteDiary(viewing.id);
    setViewingId(null);
  };

  const importFontFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['ttf', 'otf', 'woff', 'woff2'].includes(ext)) {
      notify('Use a .ttf, .otf, .woff or .woff2 font file', 'warning');
      return;
    }
    if (file.size > 1_500_000) {
      notify('Font file is too large. Use a file under 1.5 MB.', 'warning');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const family = `tempo-font-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14) || 'font'}`;
      const name = file.name.replace(/\.[^.]+$/, '') || 'Imported font';
      const saved = addDiaryFont({ name, family, dataUrl, format: ext });
      try {
        const face = new FontFace(saved.family, `url(${saved.dataUrl})`);
        const loaded = await face.load();
        document.fonts.add(loaded);
      } catch {
        notify('Font saved. This device may not load it.', 'warning');
      }
      notify(`Font “${name}” is ready. Use it in Format or Page.`, 'success');
    } catch {
      notify('Could not read the font file', 'warning');
    }
  };

  const runExport = (kind: 'html' | 'md') => {
    const stamp = dateKey();
    if (kind === 'html') {
      downloadFile(`tempo-diary-${stamp}.html`, buildDiaryHtml(data.diaries), 'text/html;charset=utf-8');
    } else {
      downloadFile(`tempo-diary-${stamp}.md`, buildDiaryMarkdown(data.diaries), 'text/markdown;charset=utf-8');
    }
    notify(kind === 'html' ? 'Diary exported as an HTML file' : 'Diary exported as a Markdown file', 'success');
  };

  const requestExport = (kind: 'html' | 'md') => {
    if (data.diaries.length === 0) {
      notify('No diary entries to export yet', 'warning');
      return;
    }
    if (hasPin()) {
      setPinInput('');
      setPinError('');
      setExportKind(kind);
    } else {
      runExport(kind);
    }
  };

  const confirmExport = async () => {
    if (!exportKind || busy) return;
    setBusy(true);
    const ok = await verifyPin(pinInput.trim());
    setBusy(false);
    if (!ok) {
      setPinError('That PIN is not correct. The export was not created.');
      return;
    }
    const kind = exportKind;
    setExportKind(null);
    setPinInput('');
    runExport(kind);
  };

  const openViewer = (id: string) => {
    const entry = data.diaries.find((d) => d.id === id);
    if (!entry) return;
    if (!entry.locked) {
      setViewingId(id);
      return;
    }
    if (!hasPin()) {
      notify('Set an app PIN in Settings → PIN lock to open private entries.', 'warning');
      return;
    }
    const pin = window.prompt('Enter your PIN to open this private entry');
    if (pin === null) return;
    void verifyPin(pin.trim()).then((ok) => {
      if (ok) setViewingId(id);
      else notify('That PIN is not correct.', 'warning');
    });
  };
  const cardKey = (e: KeyboardEvent<HTMLElement>, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (selectMode) toggleSelect(id);
      else openViewer(id);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const exitSelect = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };
  const selectedCount = selectedIds.size;
  const deleteSelected = () => {
    if (selectedCount === 0) return;
    if (!window.confirm(`Delete ${selectedCount} selected ${selectedCount === 1 ? 'entry' : 'entries'}?`)) return;
    deleteDiaries([...selectedIds]);
    exitSelect();
  };

  const diaryFiles = data.diaryFiles ?? [];

  const onAddFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    for (const file of Array.from(files)) {
      if (file.size > 20_000_000) {
        notify(`${file.name} is too large`, 'warning');
        continue;
      }
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('read failed'));
          reader.readAsDataURL(file);
        });
        const type = file.type || 'application/octet-stream';
        let thumb: string | undefined;
        if (type.startsWith('image/')) {
          thumb = await makeThumb(dataUrl);
        }
        addDiaryFile({ name: file.name, type, dataUrl, thumb });
      } catch {
        notify(`Could not read ${file.name}`, 'warning');
      }
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const openFileViewer = async (file: Attachment) => {
    clearPress();
    setFileViewer(file);
    setPdfPages([]);
    if (isPdfFile(file)) {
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

  const annotateFile = async (file: Attachment, pageIndex = 0) => {
    const isPdf = isPdfFile(file);
    const isImage = file.type.startsWith('image/');
    if (!isPdf && !isImage) {
      notify('Only photos and PDFs can be annotated', 'warning');
      return;
    }
    try {
      let dataUrl = file.dataUrl;
      let width = 0;
      let height = 0;
      if (isPdf) {
        // Render the page the user chose, so every page can be annotated on its own.
        const rendered = await renderPdfPageToImage(file.dataUrl, pageIndex, 1.5);
        dataUrl = rendered.dataUrl;
        width = rendered.width;
        height = rendered.height;
      } else {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('load failed'));
          img.src = file.dataUrl;
        });
        width = img.naturalWidth;
        height = img.naturalHeight;
      }
      const doc = docFromImage(dataUrl, Math.max(320, width || 1000), Math.max(320, height || 640));
      setAnnotateDoc(doc);
      setAnnotatePage(pageIndex);
      setAnnotateSource(file);
      setFileViewer(null);
      setCanvasOpen(true);
    } catch {
      notify(`Could not open ${file.name} for annotation`, 'warning');
    }
  };

  const visibleEntries = searched.slice(0, visibleCount);

  if (viewing) {
    return (
      <DiaryEntryView
        key={viewing.id}
        entry={viewing}
        customFonts={customFonts}
        onPatch={patchViewing}
        onDelete={removeViewing}
        onImportFont={importFontFile}
        onDeleteFont={deleteDiaryFont}
        notify={notify}
        onClose={() => setViewingId(null)}
      />
    );
  }

  return (
    <div className="tool-page diary-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Diary</h1>
          </div>
          <div className="page-head-actions diary-head-actions">
            <label className="diary-search">
              <Search size={15} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search entries"
                aria-label="Search diary entries"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><X size={13} /></button>
              )}
            </label>
            {allTags.length > 0 && (
              <select className="field diary-tag-filter" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} aria-label="Filter diary by tag">
                <option value="">All tags</option>
                {allTags.map((tag) => <option key={tag} value={tag}>#{tag}</option>)}
              </select>
            )}
            <div className="diary-sort-wrap">
              <button
                type="button"
                className={`icon-btn diary-icon-btn ${sortOpen ? 'is-active' : ''}`}
                onClick={() => setSortOpen((v) => !v)}
                title={`Sort: ${SORT_OPTIONS.find((o) => o.key === sortKey)?.label}`}
                aria-label="Sort diary entries"
                aria-expanded={sortOpen}
              >
                <ArrowUpDown size={16} />
              </button>
              {sortOpen && (
                <>
                  <div className="diary-sort-backdrop" onClick={() => setSortOpen(false)} />
                  <div className="diary-sort-menu" role="menu" aria-label="Sort diary entries">
                    {SORT_OPTIONS.map(({ key, label, icon: Icon }) => (
                      <button
                        key={key}
                        type="button"
                        role="menuitemradio"
                        aria-checked={sortKey === key}
                        className={`diary-sort-item ${sortKey === key ? 'is-active' : ''}`}
                        title={label}
                        aria-label={label}
                        onClick={() => { setSortKey(key); setSortOpen(false); }}
                      >
                        <Icon size={15} />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            {data.diaries.length > 0 && (
              <button
                type="button"
                className={`btn btn-soft btn-sm ${selectMode ? 'is-active' : ''}`}
                onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
              >
                {selectMode ? <X size={14} /> : <CheckSquare size={14} />} {selectMode ? 'Cancel' : 'Select'}
              </button>
            )}
            <button type="button" className="icon-btn diary-icon-btn" onClick={() => requestExport('html')} title="Export HTML" aria-label="Export HTML"><Download size={16} /></button>
            <button type="button" className="icon-btn diary-icon-btn" onClick={() => requestExport('md')} title="Export Markdown" aria-label="Export Markdown"><FileText size={16} /></button>
            <button type="button" className="icon-btn diary-icon-btn" onClick={() => fileRef.current?.click()} disabled={busy} title="Add files" aria-label="Add files"><Upload size={16} /></button>
            <button className="btn btn-primary btn-sm" onClick={() => setChooserOpen(true)}><Plus size={15} /> New</button>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => void onAddFiles(e.target.files)} />

        {selectMode && (
          <div className="multi-bar panel diary-multi-bar">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedIds(selectedCount === searched.length ? new Set() : new Set(searched.map((d) => d.id)))}
            >
              <CheckSquare size={14} /> {selectedCount === searched.length && searched.length > 0 ? 'Unselect all' : 'Select all'}
            </button>
            <span className="multi-count">{selectedCount} selected</span>
            <div className="multi-actions">
              <button type="button" className="btn btn-danger-ghost btn-sm" disabled={selectedCount === 0} onClick={deleteSelected}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        )}

        {sorted.length === 0 && diaryFiles.length === 0 ? (
          <section className="panel diary-empty diary-empty-board">
            <h3>Your diary starts with one line</h3>
            <button className="btn btn-primary" onClick={() => setChooserOpen(true)}><Plus size={16} /> Write today’s entry</button>
          </section>
        ) : (
          <>
            {onThisDay.length > 0 && !query.trim() && !tagFilter && (
              <section className="panel on-this-day-card">
                <div className="on-this-day-head">
                  <div>
                    <h3>On this day</h3>
                    <p>Memories from earlier years</p>
                  </div>
                </div>
                <div className="on-this-day-list">
                  {onThisDay.slice(0, 6).map((entry) => (
                    <button key={entry.id} type="button" className="on-this-day-item" onClick={() => openViewer(entry.id)}>
                      <span>{format(parseKey(entry.date), 'MMM d, yyyy')}</span>
                      <strong>{entry.locked ? 'Private entry' : entry.title || prettyDay(entry.date)}</strong>
                      {entry.locked && <Lock size={12} />}
                    </button>
                  ))}
                </div>
              </section>
            )}
            {query.trim() && searched.length === 0 && (
              <p className="side-empty diary-no-results">No entries match “{query.trim()}”.</p>
            )}
            <div
              className="diary-board"
              aria-label="Diary entries and files"
              onPointerMove={movePress}
              onPointerUp={clearPress}
              onPointerCancel={clearPress}
              onContextMenu={(e) => { if ((e.target as HTMLElement).closest('.diary-card')) e.preventDefault(); }}
            >
              {visibleEntries.map((entry) => {
                const drawing = isDrawing(entry);
                const selected = selectedIds.has(entry.id);
                return (
                  <article
                    key={entry.id}
                    className={`diary-card diary-style-${entry.style} ${entry.background ? 'has-bg' : ''} ${entry.bgColor ? 'has-color' : ''} ${selectMode ? 'is-selecting' : ''} ${selected ? 'is-selected' : ''}`}
                    style={{
                      fontFamily: fontStack(entry),
                      color: entry.color === '#ffffff' ? '#1b2033' : entry.color,
                      '--diary-color': entry.color,
                      backgroundColor: entry.bgColor || undefined,
                      backgroundImage: entry.background
                        ? `linear-gradient(rgba(255, 253, 248, 0.84), rgba(255, 253, 248, 0.84)), url(${entry.background})`
                        : undefined,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    } as CSSProperties}
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      if (suppressClickRef.current) { e.preventDefault(); e.stopPropagation(); return; }
                      if (selectMode) toggleSelect(entry.id);
                      else openViewer(entry.id);
                    }}
                    onContextMenu={(e) => { e.preventDefault(); clearPress(); setContextMenu({ kind: 'entry', id: entry.id, x: e.clientX, y: e.clientY }); }}
                    onPointerDown={(e) => startPress(e, 'entry', entry.id)}
                    onKeyDown={(e) => cardKey(e, entry.id)}
                    aria-label={`${selectMode ? 'Select' : 'Open'} diary entry ${entry.title || prettyDay(entry.date)}`}
                  >
                    {selectMode && (
                      <span className={`diary-select-box ${selected ? 'is-selected' : ''}`} aria-hidden="true">
                        {selected && <CheckSquare size={15} />}
                      </span>
                    )}
                    <header className="diary-card-head">
                      <span className="diary-card-date">{format(parseKey(entry.date), 'EEE, MMM d, yyyy')}</span>
                      {entry.locked && <span className="diary-kind-chip diary-lock-chip"><Lock size={11} /> Private</span>}
                      {drawing && <span className="diary-kind-chip"><PenTool size={11} /> Drawing</span>}
                      {entry.title.trim() && <h3>{entry.title}</h3>}
                    </header>
                    {entry.locked ? (
                      <div className="diary-card-locked">
                        <Lock size={20} />
                        <span>Locked entry. Open with your PIN to read it.</span>
                      </div>
                    ) : (
                      <>
                        {entry.drawing && (
                          <img className="diary-card-drawing" src={entry.drawing} alt="Diary drawing" loading="lazy" decoding="async" />
                        )}
                        {!drawing && entry.content.trim() && (
                          <div className="diary-card-body">
                            <DiaryMarkdown text={entry.content} images={entry.images} />
                          </div>
                        )}
                        {drawing && !entry.drawing && <p className="diary-card-empty">Empty drawing page. Click to draw.</p>}
                        {!drawing && entry.images.length > 0 && (
                          <div className={`diary-card-images ${entry.images.length === 1 ? 'is-single' : ''}`}>
                            {entry.images.slice(0, 3).map((img) => (
                              <img key={img.id} src={img.dataUrl} alt={img.name} loading="lazy" decoding="async" />
                            ))}
                            {entry.images.length > 3 && <span className="diary-card-more">+{entry.images.length - 3}</span>}
                          </div>
                        )}
                        {!drawing && !entry.content.trim() && entry.images.length === 0 && (
                          <p className="diary-card-empty">Empty page. Click to write.</p>
                        )}
                      </>
                    )}
                    {(entry.tags ?? []).length > 0 && (
                      <div className="diary-card-tags">
                        {(entry.tags ?? []).map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            className={`diary-tag-chip ${tagFilter === tag ? 'is-active' : ''}`}
                            onClick={(e) => { e.stopPropagation(); if (!selectMode) setTagFilter(tagFilter === tag ? '' : tag); }}
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}
                    <footer className="diary-card-foot">
                      <span>{drawing ? 'Drawing page' : entry.customFont ? 'Imported font' : DIARY_FONT_LABEL[entry.font]}</span>
                      {!selectMode && <span className="link-btn diary-card-edit">Open</span>}
                    </footer>
                  </article>
                );
              })}
              {!selectMode && diaryFiles.map((file) => {
                const isImage = file.type.startsWith('image/');
                const isAudio = file.type.startsWith('audio/');
                const isVideo = file.type.startsWith('video/');
                const isPdf = isPdfFile(file);
                return (
                  <article
                    key={file.id}
                    className="diary-card diary-file-card"
                    style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' }}
                    onClick={(e) => {
                      if (suppressClickRef.current) { e.preventDefault(); e.stopPropagation(); return; }
                      void openFileViewer(file);
                    }}
                    onContextMenu={(e) => { e.preventDefault(); clearPress(); setContextMenu({ kind: 'file', id: file.id, x: e.clientX, y: e.clientY }); }}
                    onPointerDown={(e) => startPress(e, 'file', file.id)}
                  >
                    <header className="diary-card-head" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span className="diary-card-date">File</span>
                      {isImage && <ImageIcon size={13} />}
                      {isAudio && <Music size={13} />}
                      {isVideo && <Film size={13} />}
                      {isPdf && <FileText size={13} />}
                      {!isImage && !isAudio && !isVideo && !isPdf && <File size={13} />}
                    </header>
                    {isImage && (
                      <div className="diary-file-thumb">
                        <img src={file.thumb ?? file.dataUrl} alt={file.name} loading="lazy" decoding="async" />
                      </div>
                    )}
                    {isAudio && (
                      <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
                        <audio controls src={file.dataUrl} className="diary-inline-media" />
                      </div>
                    )}
                    {isVideo && (
                      <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
                        <video
                          controls
                          playsInline
                          preload="metadata"
                          src={file.dataUrl}
                          className="diary-inline-media"
                          onPlay={(e) => {
                            document.querySelectorAll('video').forEach((v) => { if (v !== e.currentTarget) v.pause(); });
                          }}
                          onClick={(e) => { const v = e.currentTarget; if (v.requestFullscreen) void v.requestFullscreen().catch(() => undefined); }}
                        />
                      </div>
                    )}
                    <h3 style={{ fontSize: 13, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.name}>{file.name}</h3>
                  </article>
                );
              })}
            </div>
            {visibleCount < searched.length && (
              <div className="diary-more-row">
                <button className="btn btn-soft" onClick={() => setVisibleCount((v) => v + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, searched.length - visibleCount)} more entries
                </button>
                <span className="diary-more-count">Showing {visibleEntries.length} of {searched.length}</span>
              </div>
            )}
          </>
        )}
      </div>

      {chooserOpen && (
        <Modal title="New entry" onClose={() => setChooserOpen(false)} size="sm">
          <div className="diary-kind-choices">
            <button type="button" className="diary-kind-choice is-drawing" onClick={() => createEntry('drawing')}>
              <span className="diary-kind-icon"><PenTool size={26} /></span>
              <strong>Drawing page</strong>
              <p>Write or sketch on one long page that grows with your notes. Brushes, shapes, photos, text and layers work like a notebook.</p>
              <em>Opens the bamboo-paper canvas</em>
            </button>
            <button type="button" className="diary-kind-choice is-text" onClick={() => createEntry('text')}>
              <span className="diary-kind-icon"><Sigma size={26} /></span>
              <strong>LaTeX / text page</strong>
              <p>Clean typed notes and math. Preview fills the screen, and Edit opens the code. Put pictures between lines and change the font of selected text.</p>
              <em>Opens the full-screen preview</em>
            </button>
          </div>
        </Modal>
      )}

      {contextMenu && createPortal(
        <div className="diary-pop-backdrop" onClick={() => setContextMenu(null)} onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }}>
          <div
            className="diary-pop"
            role="menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
          >
            {contextMenu.kind === 'entry' ? (() => {
              const entry = data.diaries.find((d) => d.id === contextMenu.id);
              if (!entry) return null;
              const close = () => setContextMenu(null);
              const rename = () => {
                const name = window.prompt('Rename entry', entry.title || prettyDay(entry.date));
                if (name === null) return;
                updateDiary(entry.id, { title: name.trim() });
                notify('Entry renamed', 'success');
                close();
              };
              const changeDate = () => {
                const next = window.prompt('Change date (YYYY-MM-DD)', entry.date);
                if (!next) return;
                updateDiary(entry.id, { date: next });
                notify('Date updated', 'success');
                close();
              };
              return (
                <>
                  <button type="button" role="menuitem" className="diary-pop-item" onClick={() => { close(); openViewer(entry.id); }}><Eye size={14} /> Open</button>
                  <button type="button" role="menuitem" className="diary-pop-item" onClick={rename}><Pencil size={14} /> Rename</button>
                  <button type="button" role="menuitem" className="diary-pop-item" onClick={changeDate}><CalendarClock size={14} /> Change date</button>
                  <button type="button" role="menuitem" className="diary-pop-item" onClick={() => { close(); setSelectMode(true); setSelectedIds(new Set([entry.id])); }}><CheckSquare size={14} /> Select</button>
                  <button type="button" role="menuitem" className="diary-pop-item is-danger" onClick={() => { if (window.confirm('Delete this entry?')) { deleteDiary(entry.id); close(); } }}><Trash2 size={14} /> Delete</button>
                </>
              );
            })() : (() => {
              const file = diaryFiles.find((f) => f.id === contextMenu.id);
              if (!file) return null;
              return (
                <>
                  <button type="button" role="menuitem" className="diary-pop-item" onClick={() => { setContextMenu(null); void openFileViewer(file); }}><Eye size={14} /> Open</button>
                </>
              );
            })()}
          </div>
        </div>,
        document.body,
      )}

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
            {isPdfFile(fileViewer) && (
              pdfLoading ? (
                <p style={{ color: 'var(--text-3)' }}>Loading PDF…</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '70vh', overflow: 'auto' }}>
                  {pdfPages.map((page, i) => (
                    <div key={i} className="pdf-page">
                      <img src={page} alt={`Page ${i + 1}`} style={{ width: '100%', borderRadius: 6, border: '1px solid var(--border)' }} />
                      <div className="pdf-page-foot">
                        <span>Page {i + 1} of {pdfPages.length}</span>
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => { const f = fileViewer; setFileViewer(null); void annotateFile(f, i); }}><PenTool size={13} /> Annotate this page</button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
            {!fileViewer.type.startsWith('image/') && !fileViewer.type.startsWith('audio/') && !fileViewer.type.startsWith('video/') && !isPdfFile(fileViewer) && (
              <a href={fileViewer.dataUrl} download={fileViewer.name} className="btn btn-primary">Download {fileViewer.name}</a>
            )}
            <div className="diary-viewer-actions">
              {canAnnotateFile(fileViewer) && !isPdfFile(fileViewer) && (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => void annotateFile(fileViewer)}><PenTool size={14} /> Annotate</button>
              )}
              <a href={fileViewer.dataUrl} download={fileViewer.name} className="btn btn-ghost btn-sm" onClick={(e) => e.stopPropagation()}><Download size={14} /> Save</a>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                onClick={() => {
                  if (!window.confirm(`Remove ${fileViewer.name}?`)) return;
                  deleteDiaryFile(fileViewer.id);
                  setFileViewer(null);
                  setPdfPages([]);
                }}
              ><Trash2 size={14} /> Delete</button>
            </div>
          </div>
        </Modal>
      )}

      {canvasOpen && (
        <DiaryCanvasEditor
          initial={annotateDoc ?? undefined}
          title={annotateSource?.name || 'Annotate'}
          customFonts={customFonts.map((f) => ({ name: f.name, family: f.family }))}
          onClose={() => { setCanvasOpen(false); setAnnotateDoc(null); setAnnotateSource(null); setAnnotatePage(0); }}
          onSave={async (doc, preview) => {
            const baseName = annotateSource ? annotateSource.name.replace(/\.[^.]+$/, '') : 'annotated';
            const pageSuffix = annotateSource && isPdfFile(annotateSource) ? `-page-${annotatePage + 1}` : '';
            const thumb = await makeThumb(preview);
            addDiaryFile({ name: `${baseName}${pageSuffix}-annotated.png`, type: 'image/png', dataUrl: preview, thumb });
            setCanvasOpen(false);
            setAnnotateDoc(null);
            setAnnotateSource(null);
            setAnnotatePage(0);
            notify(annotateSource && isPdfFile(annotateSource) ? `Annotated page ${annotatePage + 1} saved to diary files` : 'Annotated image saved to diary files', 'success');
          }}
        />
      )}

      {exportKind && (
        <Modal title="Confirm export" onClose={() => setExportKind(null)} size="sm">
          <div className="diary-export-modal">
            <div className="diary-export-lock"><Lock size={18} /> Export as {exportKind === 'html' ? 'HTML' : 'Markdown'}</div>
            <label className="form-field">
              <span>PIN</span>
              <input
                autoFocus
                type="password"
                inputMode="numeric"
                className="field"
                value={pinInput}
                onChange={(e) => { setPinInput(e.target.value); setPinError(''); }}
                onKeyDown={(e) => { if (e.key === 'Enter') void confirmExport(); }}
                placeholder="Enter your PIN"
                maxLength={16}
              />
            </label>
            {pinError && <div className="lock-error" role="alert">{pinError}</div>}
            <div className="modal-actions-row">
              <div className="modal-actions-left" />
              <div className="modal-actions-right">
                <button className="btn btn-ghost" onClick={() => setExportKind(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={() => void confirmExport()} disabled={!pinInput.trim() || busy}>{busy ? 'Checking…' : 'Export diary'}</button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
