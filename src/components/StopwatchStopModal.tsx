import { useMemo, useState } from 'react';
import { Scissors, Check } from 'lucide-react';
import type { FocusKind, FocusSegment } from '../types';
import { formatMinLabel } from '../lib/layers';
import { announceFocusFinished } from '../lib/focusFinish';
import { trimSegments, type StopwatchResult, type TimerSegment } from '../lib/timer';
import { useStore } from '../lib/store';
import { Modal } from './Modal';

interface AddSessionInput {
  minutes: number;
  taskId?: string;
  kind?: FocusKind;
  startedAt?: string;
  endedAt?: string;
  segments?: FocusSegment[];
}

export interface StopwatchSaver {
  (input: AddSessionInput): unknown;
}

/** Save a stopwatch result as a focus session and return the recorded minutes. */
export function saveStopwatch(addFocusSession: StopwatchSaver, result: StopwatchResult, segments: TimerSegment[]): number {
  const totalMs = segments.reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0);
  const minutes = Math.max(1, Math.round(totalMs / 60_000));
  addFocusSession({
    minutes,
    taskId: result.taskId ?? undefined,
    kind: 'stopwatch',
    startedAt: new Date(result.startedAt).toISOString(),
    endedAt: new Date(result.endedAt).toISOString(),
    segments: segments.map((s) => ({ start: new Date(s.start).toISOString(), end: new Date(s.end).toISOString() })),
  });
  return minutes;
}

const clock = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function StopwatchStopModal({ snapshot, onClose }: { snapshot: StopwatchResult; onClose: () => void }) {
  const { addFocusSession, notify } = useStore();
  const [trim, setTrim] = useState(false);
  const [fromText, setFromText] = useState(clock(Math.max(snapshot.startedAt, snapshot.endedAt - 15 * 60_000)));
  const [toText, setToText] = useState(clock(snapshot.endedAt));

  const parseClock = (text: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
    if (!m) return null;
    const d = new Date(snapshot.startedAt);
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    let ms = d.getTime();
    if (ms < snapshot.startedAt - 6 * 3600_000) ms += 24 * 3600_000;
    return ms;
  };

  const cut = useMemo(() => {
    const start = parseClock(fromText);
    const end = parseClock(toText);
    if (start === null || end === null || end <= start) return { valid: false, segments: snapshot.segments };
    const segments = trimSegments(snapshot.segments, start, end);
    return { valid: true, segments };
  }, [fromText, toText, snapshot]);

  const keptMs = cut.segments.reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0);
  const keptLabel = formatMinLabel(keptMs / 60_000);
  const originalLabel = formatMinLabel(snapshot.totalMs / 60_000);

  const keepAll = () => {
    const minutes = saveStopwatch(addFocusSession, snapshot, snapshot.segments);
    notify(`Flow session saved · ${formatMinLabel(minutes)}`, 'success');
    announceFocusFinished({ taskId: snapshot.taskId, kind: 'stopwatch', minutes });
    onClose();
  };

  const saveTrimmed = () => {
    if (!cut.valid || keptMs < 60_000) {
      notify('Pick a valid interval. At least one minute must stay.', 'warning');
      return;
    }
    const minutes = saveStopwatch(addFocusSession, snapshot, cut.segments);
    notify(`Flow session saved · ${formatMinLabel(minutes)} after cutting paused time`, 'success');
    announceFocusFinished({ taskId: snapshot.taskId, kind: 'stopwatch', minutes });
    onClose();
  };

  return (
    <Modal
      title="That was a long flow session"
      subtitle={`You recorded ${originalLabel}. Is the full time right, or should an interval be cut?`}
      onClose={onClose}
      size="md"
    >
      <div className="stopstop-body">
        <div className="stopstop-summary">
          <div><span>Session</span><strong>{clock(snapshot.startedAt)} – {clock(snapshot.endedAt)}</strong></div>
          <div><span>Recorded</span><strong>{originalLabel}</strong></div>
          <div><span>Work segments</span><strong>{snapshot.segments.length}</strong></div>
        </div>

        {!trim ? (
          <div className="stopstop-actions">
            <button className="btn btn-primary" onClick={keepAll}><Check size={16} /> Keep all {originalLabel}</button>
            <button className="btn btn-ghost" onClick={() => setTrim(true)}><Scissors size={16} /> Cut an interval</button>
          </div>
        ) : (
          <div className="stopstop-trim">
            <p className="stopstop-hint">Choose the clock interval to remove from the record. Time outside the session is ignored.</p>
            <div className="stopstop-inputs">
              <label className="form-field"><span>Cut from</span><input className="field" type="time" value={fromText} onChange={(e) => setFromText(e.target.value)} /></label>
              <label className="form-field"><span>Cut to</span><input className="field" type="time" value={toText} onChange={(e) => setToText(e.target.value)} /></label>
            </div>
            {snapshot.segments.length > 1 && (
              <p className="stopstop-segments">Pauses were already removed. Work intervals: {snapshot.segments.map((s) => `${clock(s.start)}–${clock(s.end)}`).join(', ')}</p>
            )}
            <div className="stopstop-result">
              <span>Time after cutting</span>
              <strong>{cut.valid && keptMs >= 60_000 ? keptLabel : '—'}</strong>
            </div>
            <div className="stopstop-actions">
              <button className="btn btn-ghost" onClick={() => setTrim(false)}>Back</button>
              <button className="btn btn-primary" onClick={saveTrimmed} disabled={!cut.valid || keptMs < 60_000}><Check size={16} /> Save {cut.valid && keptMs >= 60_000 ? keptLabel : ''}</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
