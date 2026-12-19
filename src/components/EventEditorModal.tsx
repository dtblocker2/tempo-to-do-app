import { useState } from 'react';
import { addDays, addMonths, addYears } from 'date-fns';
import { Check, Pin, Trash2 } from 'lucide-react';
import type { CountdownFont, CountdownStyle, Repeat } from '../types';
import { dateKey } from '../lib/date';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { Modal } from './Modal';

const EVENT_COLORS = ['#4f6ef7', '#ef7a6b', '#8b5cf6', '#0e9f76', '#d98a12', '#db4b8a', '#0ea5b7', '#1f2937'];
const ICON_PICKS = ['🎂', '✈️', '💍', '🎓', '🎉', '🏁', '❤️', '⏳', '🎯', '🌴', '🎵', '📚'];

const STYLE_OPTIONS: { id: CountdownStyle; label: string; hint: string }[] = [
  { id: 'gradient', label: 'Gradient', hint: 'Rich colour fade' },
  { id: 'solid', label: 'Solid', hint: 'One bold colour' },
  { id: 'glass', label: 'Glass', hint: 'Soft tinted card' },
  { id: 'minimal', label: 'Minimal', hint: 'Clean outline' },
];

const FONT_OPTIONS: { id: CountdownFont; label: string }[] = [
  { id: 'sans', label: 'Sans' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Mono' },
  { id: 'rounded', label: 'Rounded' },
];

export function EventEditorModal({ eventId }: { eventId?: string }) {
  const { data, addCountdown, updateCountdown, deleteCountdown, notify } = useStore();
  const { closeModal } = useUi();
  const existing = eventId ? data.countdowns.find((c) => c.id === eventId) : undefined;

  const [title, setTitle] = useState(existing?.title ?? '');
  const [date, setDate] = useState(existing?.date ?? dateKey(addDays(new Date(), 7)));
  const [time, setTime] = useState(existing?.time ?? '');
  const [color, setColor] = useState(existing?.color ?? EVENT_COLORS[1]);
  const [note, setNote] = useState(existing?.note ?? '');
  const [repeat, setRepeat] = useState<Repeat>(existing?.repeat ?? 'none');
  const [icon, setIcon] = useState(existing?.icon ?? '');
  const [style, setStyle] = useState<CountdownStyle>(existing?.style ?? 'gradient');
  const [font, setFont] = useState<CountdownFont>(existing?.font ?? 'sans');
  const [showSeconds, setShowSeconds] = useState(existing?.showSeconds ?? true);
  const [pinned, setPinned] = useState(existing?.pinned ?? false);

  const canSave = title.trim().length > 0 && !!date;
  const previewColor = color;
  const previewBackground =
    style === 'gradient'
      ? `linear-gradient(135deg, ${previewColor} 0%, color-mix(in srgb, ${previewColor} 66%, #14182a) 100%)`
      : style === 'solid'
        ? previewColor
        : style === 'glass'
          ? `color-mix(in srgb, ${previewColor} 18%, var(--surface, #ffffff))`
          : 'transparent';

  const save = () => {
    if (!canSave) return;
    const payload = {
      title: title.trim(),
      date,
      time: time || undefined,
      color,
      note: note.trim() || undefined,
      repeat,
      icon: icon.trim() || undefined,
      style,
      font,
      showSeconds,
      pinned,
    };
    if (existing) {
      updateCountdown(existing.id, payload);
      notify('Countdown updated', 'success');
    } else {
      addCountdown(payload);
    }
    closeModal();
  };

  const remove = () => {
    if (!existing) return;
    if (!window.confirm(`Remove “${existing.title}”?`)) return;
    deleteCountdown(existing.id);
    closeModal();
  };

  const quickDate = (kind: 'week' | 'month' | 'year') => {
    const base = new Date();
    setDate(dateKey(kind === 'week' ? addDays(base, 7) : kind === 'month' ? addMonths(base, 1) : addYears(base, 1)));
  };

  return (
    <Modal
      title={existing ? 'Edit countdown' : 'New countdown'}
      onClose={closeModal}
      size="md"
    >
      <div className="event-editor" style={{ '--event-color': color } as React.CSSProperties}>
        <div
          className={`event-preview cd-style-${style} cd-font-${font}`}
          style={{ background: previewBackground, color: style === 'glass' || style === 'minimal' ? 'var(--text)' : '#fff' }}
        >
          {icon.trim() && <span className="event-preview-icon">{icon.trim()}</span>}
          <strong>{title.trim() || 'Countdown'}</strong>
          <span>{date ? new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(`${date}T12:00:00`)) : 'Pick a date'}{time ? ` · ${time}` : ''}</span>
        </div>

        <label className="form-field">
          <span>Title</span>
          <input autoFocus className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Trip to Kyoto" maxLength={42} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
        </label>

        <div className="form-row-2">
          <label className="form-field">
            <span>Date</span>
            <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="form-field">
            <span>Time <em>optional</em></span>
            <input type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>

        <div className="quick-date-row">
          <span>Quick pick</span>
          <button type="button" className="pick-chip" onClick={() => quickDate('week')}>In a week</button>
          <button type="button" className="pick-chip" onClick={() => quickDate('month')}>In a month</button>
          <button type="button" className="pick-chip" onClick={() => quickDate('year')}>In a year</button>
        </div>

        <div className="form-field">
          <span>Icon <em>optional</em></span>
          <div className="emoji-quick-row">
            <button type="button" className={`pick-chip ${icon === '' ? 'is-active' : ''}`} onClick={() => setIcon('')}>None</button>
            {ICON_PICKS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`emoji-quick ${icon === emoji ? 'is-active' : ''}`}
                onClick={() => setIcon(icon === emoji ? '' : emoji)}
                aria-label={`Use ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
          <input className="field emoji-custom-input" value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="Or type any emoji" maxLength={8} aria-label="Custom icon" />
        </div>

        <div className="form-field">
          <span>Colour</span>
          <div className="color-row">
            {EVENT_COLORS.map((c) => (
              <button key={c} type="button" className={`color-swatch ${color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`}>
                {color === c && <Check size={13} strokeWidth={3} />}
              </button>
            ))}
            <input type="color" className="dr-color-input" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Custom colour" title="Custom colour" />
          </div>
        </div>

        <div className="form-field">
          <span>Style</span>
          <div className="cd-style-grid">
            {STYLE_OPTIONS.map((option) => (
              <button key={option.id} type="button" className={`cd-style-pick ${style === option.id ? 'is-active' : ''}`} onClick={() => setStyle(option.id)}>
                <span className={`cd-style-preview cd-style-${option.id}`} style={{ background: option.id === 'gradient' ? `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 60%, #14182a))` : option.id === 'solid' ? color : option.id === 'glass' ? `color-mix(in srgb, ${color} 20%, #fff)` : 'transparent', borderColor: color }} />
                <strong>{option.label}</strong>
                <em>{option.hint}</em>
              </button>
            ))}
          </div>
        </div>

        <div className="form-row-2">
          <div className="form-field">
            <span>Number font</span>
            <div className="seg-control">
              {FONT_OPTIONS.map((option) => (
                <button key={option.id} type="button" className={font === option.id ? 'is-active' : ''} onClick={() => setFont(option.id)}>{option.label}</button>
              ))}
            </div>
          </div>
          <div className="form-field">
            <span>Repeat</span>
            <select className="field" value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
              <option value="none">Does not repeat</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
        </div>

        <div className="cd-toggle-row">
          <label className="cd-toggle">
            <span>Show seconds</span>
            <input type="checkbox" className="switch-input" checked={showSeconds} onChange={(e) => setShowSeconds(e.target.checked)} />
            <span className="switch-ui" />
          </label>
          <label className="cd-toggle">
            <span><Pin size={13} /> Pin to top</span>
            <input type="checkbox" className="switch-input" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <span className="switch-ui" />
          </label>
        </div>

        <label className="form-field">
          <span>Note <em>optional</em></span>
          <textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" maxLength={180} />
        </label>
      </div>

      <div className="modal-actions-row">
        <div className="modal-actions-left">
          {existing && <button className="btn btn-danger-ghost" onClick={remove}><Trash2 size={15} /> Delete countdown</button>}
        </div>
        <div className="modal-actions-right">
          <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!canSave}>{existing ? 'Save countdown' : 'Start counting down'}</button>
        </div>
      </div>
    </Modal>
  );
}
