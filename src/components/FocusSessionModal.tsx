import { useState, type FormEvent } from 'react';
import { Check, Gauge, Plus, Zap } from 'lucide-react';
import type { FocusKind } from '../types';
import { dateKey } from '../lib/date';
import { useStore } from '../lib/store';
import { Modal } from './Modal';

interface FocusSessionModalProps {
  onClose: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Manually add a finished pomodoro or stopwatch session to the focus history. */
export function FocusSessionModal({ onClose }: FocusSessionModalProps) {
  const { data, addFocusSession, notify } = useStore();
  const [kind, setKind] = useState<FocusKind>('pomodoro');
  const [minutes, setMinutes] = useState(String(Math.max(1, Math.round(data.settings.focusMinutes || 25))));
  const [date, setDate] = useState(dateKey());
  const [startTime, setStartTime] = useState(() => {
    const d = new Date(Date.now() - Math.max(1, data.settings.focusMinutes || 25) * 60_000);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [taskId, setTaskId] = useState('');
  const [error, setError] = useState('');

  const activeTasks = data.tasks.filter((t) => !t.completed);

  const computeRange = (): { startedAt: Date; endedAt: Date; mins: number } | null => {
    const mins = Math.round(Number(minutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime)) return null;
    const startedAt = new Date(`${date}T${startTime}:00`);
    if (Number.isNaN(startedAt.getTime())) return null;
    return { startedAt, endedAt: new Date(startedAt.getTime() + mins * 60_000), mins };
  };

  const preview = computeRange();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const range = computeRange();
    if (!range) {
      setError('Enter a valid date, start time and a length from 1 to 1440 minutes.');
      return;
    }
    addFocusSession({
      minutes: range.mins,
      kind,
      taskId: taskId || undefined,
      startedAt: range.startedAt.toISOString(),
      endedAt: range.endedAt.toISOString(),
    });
    notify(`${kind === 'stopwatch' ? 'Stopwatch' : 'Pomodoro'} session added · ${range.mins} min`, 'success');
    onClose();
  };

  return (
    <Modal title="Add a focus session" subtitle="Record a finished pomodoro or stopwatch session by hand." onClose={onClose} size="md">
      <form className="focus-add-form" onSubmit={submit}>
        <div className="focus-kind-toggle" role="radiogroup" aria-label="Session type">
          <button type="button" role="radio" aria-checked={kind === 'pomodoro'} className={kind === 'pomodoro' ? 'is-active' : ''} onClick={() => { setKind('pomodoro'); if (!minutes || minutes === '1') setMinutes(String(Math.max(1, data.settings.focusMinutes || 25))); }}>
            <Zap size={16} />
            <span><strong>Pomodoro</strong><em>Timed focus session</em></span>
          </button>
          <button type="button" role="radio" aria-checked={kind === 'stopwatch'} className={kind === 'stopwatch' ? 'is-active' : ''} onClick={() => setKind('stopwatch')}>
            <Gauge size={16} />
            <span><strong>Stopwatch</strong><em>Open flow session</em></span>
          </button>
        </div>

        <div className="form-row-2">
          <label className="form-field">
            <span>Length in minutes</span>
            <input type="number" min={1} max={1440} className="field" value={minutes} onChange={(e) => { setMinutes(e.target.value); setError(''); }} inputMode="numeric" />
          </label>
          <label className="form-field">
            <span>Linked task <em>optional</em></span>
            <select className="field" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">No task — just focus</option>
              {activeTasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </label>
        </div>

        <div className="form-row-2">
          <label className="form-field">
            <span>Date</span>
            <input type="date" className="field" value={date} onChange={(e) => { setDate(e.target.value); setError(''); }} />
          </label>
          <label className="form-field">
            <span>Start time</span>
            <input type="time" className="field" value={startTime} onChange={(e) => { setStartTime(e.target.value); setError(''); }} />
          </label>
        </div>

        {preview && (
          <p className="focus-add-preview">
            <Check size={14} /> Adds {preview.mins} min on {date} from {startTime} to {`${pad(preview.endedAt.getHours())}:${pad(preview.endedAt.getMinutes())}`}
            {preview.endedAt.toDateString() !== preview.startedAt.toDateString() ? ' (next day)' : ''}.
          </p>
        )}
        {error && <div className="lock-error" role="alert">{error}</div>}

        <div className="modal-actions-row">
          <div className="modal-actions-left" />
          <div className="modal-actions-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary"><Plus size={15} /> Add session</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
