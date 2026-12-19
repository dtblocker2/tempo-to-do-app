import { useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeftRight, Check, HandCoins, ImagePlus, PackageOpen, RotateCcw, Trash2, X } from 'lucide-react';
import { dateKey, prettyDay } from '../lib/date';
import { useStore } from '../lib/store';

type Direction = 'lent' | 'borrowed';

const readImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });

export function LoansView() {
  const { data, addLoan, updateLoan, deleteLoan, notify } = useStore();
  const today = dateKey();
  const [direction, setDirection] = useState<Direction>('lent');
  const [item, setItem] = useState('');
  const [person, setPerson] = useState('');
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [filter, setFilter] = useState<'all' | Direction>('all');
  const [showReturned, setShowReturned] = useState(true);
  const photoRef = useRef<HTMLInputElement>(null);

  const activeLent = data.loans.filter((l) => l.direction === 'lent' && !l.returned).length;
  const activeBorrowed = data.loans.filter((l) => l.direction === 'borrowed' && !l.returned).length;
  const returnedCount = data.loans.filter((l) => l.returned).length;

  const list = useMemo(
    () =>
      [...data.loans]
        .filter((l) => (filter === 'all' ? true : l.direction === filter))
        .filter((l) => (showReturned ? true : !l.returned))
        .sort((a, b) => Number(a.returned) - Number(b.returned) || b.date.localeCompare(a.date)),
    [data.loans, filter, showReturned],
  );

  const onPhotoFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Choose an image file for the photo', 'warning');
      return;
    }
    if (file.size > 1_500_000) {
      notify('That photo is large. Use one under 1.5 MB to keep local storage free.', 'warning');
      return;
    }
    try {
      setPhoto(await readImage(file));
    } catch {
      notify('Could not read that image', 'warning');
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!item.trim()) {
      notify('Add a name for the item', 'warning');
      return;
    }
    if (!person.trim()) {
      notify('Add the name of the person', 'warning');
      return;
    }
    addLoan({ direction, item: item.trim(), person: person.trim(), date: date || today, description: description.trim(), photo });
    setItem('');
    setPerson('');
    setDescription('');
    setPhoto(undefined);
    setDate(today);
    if (photoRef.current) photoRef.current.value = '';
  };

  const remove = (id: string, name: string) => {
    if (window.confirm(`Delete “${name}” from your list?`)) deleteLoan(id);
  };

  return (
    <div className="tool-page loans-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Borrowed &amp; lent</h1>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <div className="kpi-row loans-kpis">
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><HandCoins size={19} /></span>
            <div><strong>{activeLent}<em>{activeLent === 1 ? ' item' : ' items'}</em></strong><span>Lent out, not returned</span></div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#fdf3e2', color: '#d98a12' }}><ArrowLeftRight size={19} /></span>
            <div><strong>{activeBorrowed}<em>{activeBorrowed === 1 ? ' item' : ' items'}</em></strong><span>Borrowed, not returned</span></div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><Check size={19} /></span>
            <div><strong>{returnedCount}<em>{returnedCount === 1 ? ' item' : ' items'}</em></strong><span>Returned</span></div>
          </div>
        </div>

        <div className="loans-layout">
          <form className="panel loans-form" onSubmit={submit}>
            <div className="side-head">
              <h3><PackageOpen size={16} /> Add an item</h3>
            </div>
            <div className="loans-direction" role="group" aria-label="Direction">
              <button type="button" className={direction === 'lent' ? 'is-active' : ''} onClick={() => setDirection('lent')} aria-pressed={direction === 'lent'}>
                I lent it
              </button>
              <button type="button" className={direction === 'borrowed' ? 'is-active' : ''} onClick={() => setDirection('borrowed')} aria-pressed={direction === 'borrowed'}>
                I borrowed it
              </button>
            </div>

            <label className="form-field">
              <span>Item</span>
              <input className="field" value={item} onChange={(e) => setItem(e.target.value)} placeholder={direction === 'lent' ? 'e.g. Camera lens' : 'e.g. Sleeping bag'} maxLength={60} />
            </label>
            <label className="form-field">
              <span>Person <em>required</em></span>
              <input className="field" value={person} onChange={(e) => setPerson(e.target.value)} placeholder={direction === 'lent' ? 'Who has it?' : 'Who gave it to you?'} maxLength={50} />
            </label>
            <div className="form-row-2">
              <label className="form-field">
                <span>Date</span>
                <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <div className="form-field">
                <span>Photo <em>optional</em></span>
                {photo ? (
                  <div className="loans-photo-picked">
                    <img src={photo} alt="Selected item" />
                    <button type="button" className="icon-btn" onClick={() => { setPhoto(undefined); if (photoRef.current) photoRef.current.value = ''; }} aria-label="Remove photo"><X size={14} /></button>
                  </div>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm loans-photo-btn" onClick={() => photoRef.current?.click()}><ImagePlus size={15} /> Add photo</button>
                )}
                <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => void onPhotoFile(e.target.files?.[0])} />
              </div>
            </div>
            <label className="form-field">
              <span>Description <em>optional</em></span>
              <textarea className="field" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Condition, due date, or a small reminder…" maxLength={240} />
            </label>
            <button type="submit" className="btn btn-primary loans-submit" disabled={!item.trim() || !person.trim()}>
              {direction === 'lent' ? 'Save lent item' : 'Save borrowed item'}
            </button>
          </form>

          <section className="panel loans-list-panel">
            <div className="loans-list-head">
              <div className="segmented">
                {(['all', 'lent', 'borrowed'] as const).map((f) => (
                  <button key={f} className={filter === f ? 'is-active' : ''} onClick={() => setFilter(f)}>
                    {f === 'all' ? 'All' : f === 'lent' ? 'Lent' : 'Borrowed'}
                  </button>
                ))}
              </div>
              <label className="loans-show-returned">
                <input type="checkbox" checked={showReturned} onChange={(e) => setShowReturned(e.target.checked)} />
                <span>Show returned</span>
              </label>
            </div>

            {list.length === 0 ? (
              <p className="side-empty">No items yet.</p>
            ) : (
              <div className="loans-list">
                {list.map((loan) => (
                  <article key={loan.id} className={`loan-card ${loan.returned ? 'is-returned' : ''}`}>
                    {loan.photo ? <img className="loan-photo" src={loan.photo} alt={loan.item} /> : <span className="loan-photo loan-photo-empty"><PackageOpen size={20} /></span>}
                    <div className="loan-body">
                      <div className="loan-top">
                        <strong>{loan.item}</strong>
                        <span className={`loan-dir ${loan.direction}`}>{loan.direction === 'lent' ? 'Lent out' : 'Borrowed'}</span>
                      </div>
                      <span className="loan-person">{loan.direction === 'lent' ? 'With' : 'From'} <strong>{loan.person}</strong> · {prettyDay(loan.date, { year: true })}</span>
                      {loan.description && <p className="loan-desc">{loan.description}</p>}
                      {loan.returned && <span className="loan-returned-tag"><Check size={12} /> Returned{loan.returnedAt ? ` ${prettyDay(dateKey(new Date(loan.returnedAt)))}` : ''}</span>}
                    </div>
                    <div className="loan-actions">
                      <button className={`btn btn-sm ${loan.returned ? 'btn-ghost' : 'btn-soft'}`} onClick={() => updateLoan(loan.id, { returned: !loan.returned })}>
                        {loan.returned ? <><RotateCcw size={13} /> Undo</> : <><Check size={13} /> Returned</>}
                      </button>
                      <button className="icon-btn danger-hover" onClick={() => remove(loan.id, loan.item)} aria-label={`Delete ${loan.item}`} title="Delete item"><Trash2 size={14} /></button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
