import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { format } from 'date-fns';
import { Download, Eye, File, FileText, Film, Image as ImageIcon, Lock, Music, PenTool, Play, Plus, Sigma, Upload, X } from 'lucide-react';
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

const fontStack = (entry: DiaryEntry): string =>
  entry.customFont ? `'${entry.customFont}', ${DIARY_FONT_CSS[entry.font]}` : DIARY_FONT_CSS[entry.font];

const isDrawing = (entry: DiaryEntry): boolean => entry.kind === 'drawing' || !!entry.canvas;

export function DiaryView() {
  const { data, addDiary, updateDiary, deleteDiary, addDiaryFont, deleteDiaryFont, addDiaryFile, deleteDiaryFile, notify } = useStore();
  const customFonts = data.diaryFonts ?? [];
  const [sortKey, setSortKey] = useState<'date-desc' | 'date-asc' | 'created' | 'modified' | 'name'>('date-desc');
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

  const [viewingId, setViewingId] = useState<string | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [exportKind, setExportKind] = useState<'html' | 'md' | null>(null);
  const [contextId, setContextId] = useState<string | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileViewer, setFileViewer] = useState<Attachment | null>(null);
  const [pdfPages, setPdfPages] = useState<string[]>([]);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [annotateDoc, setAnnotateDoc] = useState<DiaryCanvasDoc | null>(null);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [annotateSource, setAnnotateSource] = useState<Attachment | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const viewing = viewingId ? data.diaries.find((d) => d.id === viewingId) ?? null : null;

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

  const openViewer = (id: string) => setViewingId(id);
  const cardKey = (e: KeyboardEvent<HTMLElement>, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openViewer(id);
    }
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
        addDiaryFile({ name: file.name, type: file.type || 'application/octet-stream', dataUrl });
      } catch {
        notify(`Could not read ${file.name}`, 'warning');
      }
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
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

  const annotateFile = async (file: Attachment) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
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
        const rendered = await renderPdfPageToImage(file.dataUrl, 0, 1.5);
        dataUrl = rendered.dataUrl;
        width = rendered.width;
        height = rendered.height;
        if (rendered.numPages > 1) notify(`Showing page 1 of ${rendered.numPages}`, 'default');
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
      setAnnotateSource(file);
      setCanvasOpen(true);
    } catch {
      notify(`Could not open ${file.name} for annotation`, 'warning');
    }
  };

  const visibleEntries = sorted.slice(0, visibleCount);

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
          <div className="page-head-actions">
            <select className="field diary-sort" value={sortKey} onChange={(e) => setSortKey(e.target.value as 'date-desc' | 'date-asc' | 'created' | 'modified' | 'name')} aria-label="Sort diary entries">
              <option value="date-desc">Newest first</option>
              <option value="date-asc">Oldest first</option>
              <option value="created">Date created</option>
              <option value="modified">Date modified</option>
              <option value="name">Entry name</option>
            </select>
            <button className="btn btn-ghost" onClick={() => requestExport('html')}><Download size={16} /> Export HTML</button>
            <button className="btn btn-ghost" onClick={() => requestExport('md')}><FileText size={16} /> Export Markdown</button>
            <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={busy}><Upload size={14} /> {busy ? 'Adding…' : 'Add files'}</button>
            <button className="btn btn-primary" onClick={() => setChooserOpen(true)}><Plus size={16} /> New entry</button>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => void onAddFiles(e.target.files)} />

        {sorted.length === 0 && diaryFiles.length === 0 ? (
          <section className="panel diary-empty diary-empty-board">
            <h3>Your diary starts with one line</h3>
            <button className="btn btn-primary" onClick={() => setChooserOpen(true)}><Plus size={16} /> Write today’s entry</button>
          </section>
        ) : (
          <>
            <div className="diary-board" aria-label="Diary entries and files">
              {visibleEntries.map((entry) => {
                const drawing = isDrawing(entry);
                return (
                  <article
                    key={entry.id}
                    className={`diary-card diary-style-${entry.style} ${entry.background ? 'has-bg' : ''}`}
                    style={{
                      fontFamily: fontStack(entry),
                      color: entry.color === '#ffffff' ? '#1b2033' : entry.color,
                      '--diary-color': entry.color,
                      backgroundImage: entry.background
                        ? `linear-gradient(rgba(255, 253, 248, 0.84), rgba(255, 253, 248, 0.84)), url(${entry.background})`
                        : undefined,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    } as CSSProperties}
                    role="button"
                    tabIndex={0}
                    onClick={() => openViewer(entry.id)}
                    onContextMenu={(e) => { e.preventDefault(); setContextId(entry.id); }}
                    onPointerDown={() => {
                      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
                      longPressTimer.current = window.setTimeout(() => { setContextId(entry.id); }, 480);
                    }}
                    onPointerUp={() => { if (longPressTimer.current) { window.clearTimeout(longPressTimer.current); longPressTimer.current = null; } }}
                    onPointerCancel={() => { if (longPressTimer.current) { window.clearTimeout(longPressTimer.current); longPressTimer.current = null; } }}
                    onPointerLeave={() => { if (longPressTimer.current) { window.clearTimeout(longPressTimer.current); longPressTimer.current = null; } }}
                    onKeyDown={(e) => cardKey(e, entry.id)}
                    aria-label={`Open diary entry ${entry.title || prettyDay(entry.date)}`}
                  >
                    <header className="diary-card-head">
                      <span className="diary-card-date">{format(parseKey(entry.date), 'EEE, MMM d, yyyy')}</span>
                      {drawing && <span className="diary-kind-chip"><PenTool size={11} /> Drawing</span>}
                      {entry.title.trim() && <h3>{entry.title}</h3>}
                    </header>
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
                      <div className="diary-card-images">
                        {entry.images.slice(0, 3).map((img) => (
                          <img key={img.id} src={img.dataUrl} alt={img.name} loading="lazy" decoding="async" />
                        ))}
                        {entry.images.length > 3 && <span className="diary-card-more">+{entry.images.length - 3}</span>}
                      </div>
                    )}
                    {!drawing && !entry.content.trim() && entry.images.length === 0 && (
                      <p className="diary-card-empty">Empty page. Click to write.</p>
                    )}
                    <footer className="diary-card-foot">
                      <span>{drawing ? 'Drawing page' : entry.customFont ? 'Imported font' : DIARY_FONT_LABEL[entry.font]}</span>
                      <button
                        type="button"
                        className="link-btn diary-card-edit"
                        onClick={(e) => { e.stopPropagation(); openViewer(entry.id); }}
                      >
                        Open
                      </button>
                    </footer>
                  </article>
                );
              })}
              {diaryFiles.map((file) => {
                const isImage = file.type.startsWith('image/');
                const isAudio = file.type.startsWith('audio/');
                const isVideo = file.type.startsWith('video/');
                const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
                const canAnnotate = isImage || isPdf;
                return (
                  <article key={file.id} className="diary-card diary-file-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <header className="diary-card-head">
                      <span className="diary-card-date">File</span>
                      {isImage && <ImageIcon size={12} />}
                      {isAudio && <Music size={12} />}
                      {isVideo && <Film size={12} />}
                      {isPdf && <FileText size={12} />}
                      {!isImage && !isAudio && !isVideo && !isPdf && <File size={12} />}
                    </header>
                    {isImage && <img src={file.dataUrl} alt={file.name} style={{ width: '100%', height: 90, objectFit: 'cover', borderRadius: 6 }} />}
                    <h3 style={{ fontSize: 13, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.name}>{file.name}</h3>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void openFileViewer(file)}><Eye size={12} /> View</button>
                      {canAnnotate && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void annotateFile(file)}><PenTool size={12} /> Annotate</button>
                      )}
                      <a href={file.dataUrl} download={file.name} className="btn btn-ghost btn-sm"><Download size={12} /> Save</a>
                      <button type="button" className="icon-btn" onClick={() => { if (window.confirm(`Remove ${file.name}?`)) deleteDiaryFile(file.id); }} aria-label="Remove file"><X size={12} /></button>
                    </div>
                  </article>
                );
              })}
            </div>
            {visibleCount < sorted.length && (
              <div className="diary-more-row">
                <button className="btn btn-soft" onClick={() => setVisibleCount((v) => v + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, sorted.length - visibleCount)} more entries
                </button>
                <span className="diary-more-count">Showing {visibleEntries.length} of {sorted.length}</span>
              </div>
            )}
          </>
        )}
      </div>

      {chooserOpen && (
        <Modal title="What do you want to make?" subtitle="Choose a drawing page or a LaTeX / text page." onClose={() => setChooserOpen(false)} size="md">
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

      {contextId && (
        <Modal title="Entry options" onClose={() => setContextId(null)} size="sm">
          {(() => {
            const entry = data.diaries.find((d) => d.id === contextId);
            if (!entry) return null;
            const rename = () => {
              const name = window.prompt('Rename entry', entry.title || prettyDay(entry.date));
              if (name === null) return;
              updateDiary(entry.id, { title: name.trim() });
              notify('Entry renamed', 'success');
            };
            const changeDate = () => {
              const next = window.prompt('Change date (YYYY-MM-DD)', entry.date);
              if (!next) return;
              updateDiary(entry.id, { date: next });
              notify('Date updated', 'success');
            };
            const exportPng = () => {
              if (entry.drawing) {
                downloadFile(`${entry.title || 'diary'}-${entry.date}.png`, entry.drawing, 'image/png');
                notify('Drawing exported as PNG', 'success');
              } else {
                notify('No drawing to export as PNG', 'warning');
              }
            };
            const exportHtml = () => {
              const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${entry.title || 'Diary entry'}</title></head><body><h1>${entry.title || prettyDay(entry.date)}</h1><p>${entry.date}</p><pre>${entry.content}</pre>${entry.drawing ? `<img src="${entry.drawing}" />` : ''}</body></html>`;
              downloadFile(`${entry.title || 'diary'}-${entry.date}.html`, html, 'text/html;charset=utf-8');
              notify('Entry exported as HTML', 'success');
            };
            return (
              <div className="diary-export-modal">
                <div className="modal-actions-row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <button className="btn btn-ghost" onClick={rename}>Rename</button>
                  <button className="btn btn-ghost" onClick={changeDate}>Change date</button>
                  <button className="btn btn-ghost" onClick={exportPng}>Export PNG</button>
                  <button className="btn btn-ghost" onClick={exportHtml}>Export HTML</button>
                  <button className="btn btn-danger-ghost" onClick={() => { if (window.confirm('Delete this entry?')) { deleteDiary(entry.id); setContextId(null); } }}>Delete</button>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {fileViewer && (
        <Modal title={fileViewer.name} onClose={() => { setFileViewer(null); setPdfPages([]); }} size="lg">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {fileViewer.type.startsWith('image/') && (
              <img src={fileViewer.dataUrl} alt={fileViewer.name} style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 8 }} />
            )}
            {fileViewer.type.startsWith('audio/') && (
              <audio controls src={fileViewer.dataUrl} style={{ width: '100%' }} />
            )}
            {fileViewer.type.startsWith('video/') && (
              <video controls src={fileViewer.dataUrl} style={{ width: '100%', maxHeight: '70vh', borderRadius: 8 }} />
            )}
            {(fileViewer.type === 'application/pdf' || fileViewer.name.toLowerCase().endsWith('.pdf')) && (
              pdfLoading ? (
                <p style={{ color: 'var(--text-3)' }}>Loading PDF…</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '70vh', overflow: 'auto' }}>
                  {pdfPages.map((page, i) => (
                    <img key={i} src={page} alt={`Page ${i + 1}`} style={{ width: '100%', borderRadius: 6, border: '1px solid var(--border)' }} />
                  ))}
                </div>
              )
            )}
            {!fileViewer.type.startsWith('image/') && !fileViewer.type.startsWith('audio/') && !fileViewer.type.startsWith('video/') && !(fileViewer.type === 'application/pdf' || fileViewer.name.toLowerCase().endsWith('.pdf')) && (
              <a href={fileViewer.dataUrl} download={fileViewer.name} className="btn btn-primary">Download {fileViewer.name}</a>
            )}
          </div>
        </Modal>
      )}

      {canvasOpen && (
        <DiaryCanvasEditor
          initial={annotateDoc ?? undefined}
          title={annotateSource?.name || 'Annotate'}
          customFonts={customFonts.map((f) => ({ name: f.name, family: f.family }))}
          onClose={() => { setCanvasOpen(false); setAnnotateDoc(null); setAnnotateSource(null); }}
          onSave={(doc, preview) => {
            const baseName = annotateSource ? annotateSource.name.replace(/\.[^.]+$/, '') : 'annotated';
            addDiaryFile({ name: `${baseName}-annotated.png`, type: 'image/png', dataUrl: preview });
            setCanvasOpen(false);
            setAnnotateDoc(null);
            setAnnotateSource(null);
            notify('Annotated image saved to diary files', 'success');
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
