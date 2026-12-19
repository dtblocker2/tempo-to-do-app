import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Pause, Play, RotateCcw, Square, Timer } from 'lucide-react';
import { useStore } from '../lib/store';
import { getAccent } from '../lib/theme';
import { formatMinLabel } from '../lib/layers';
import {
  MIN_WORK_MS,
  buildFocusResult,
  endStopwatch,
  ensurePomodoroReady,
  finishDiscardedFocus,
  finishFocusSession,
  getTimer,
  pauseTimer,
  pomodoroRemaining,
  resetTimer,
  startTimer,
  stopwatchSeconds,
  switchTimerMode,
  useTimer,
  workElapsedMs,
  type StopwatchResult,
  type TimerMode,
} from '../lib/timer';
import { StopwatchStopModal, saveStopwatch } from './StopwatchStopModal';
import { ShortSessionModal } from './ShortSessionModal';
import { TimerWatcher } from './TimerWatcher';

const MODE_LABEL: Record<TimerMode, string> = { focus: 'Focus', short: 'Short break', long: 'Long break', stopwatch: 'Flow stopwatch' };

/** Small always-on-top style timer window. Opened with the “Pop out” button on the Focus page. */
export function TimerPopup() {
  const { data, addFocusSession, notify } = useStore();
  const timer = useTimer();
  const { focusMinutes, shortBreak, longBreak, longBreakEvery } = data.settings;
  const breakEvery = Math.max(1, Math.min(12, Math.round(longBreakEvery || 4)));
  const durations = useMemo(
    () => ({ focus: Math.max(1, focusMinutes) * 60, short: Math.max(1, shortBreak) * 60, long: Math.max(1, longBreak) * 60 }),
    [focusMinutes, shortBreak, longBreak],
  );
  const [now, setNow] = useState(() => Date.now());
  const [stopModal, setStopModal] = useState<StopwatchResult | null>(null);
  const [shortConfirm, setShortConfirm] = useState<'stopwatch' | 'focus' | null>(null);
  const autoStart = !!data.settings.autoStartNext;

  const settings = data.settings;
  useEffect(() => {
    const root = document.documentElement;
    const accent = getAccent(settings.accent);
    root.dataset.theme = settings.theme;
    root.dataset.density = 'comfortable';
    root.style.setProperty('--accent', accent.value);
    root.style.setProperty('--accent-deep', accent.deep);
  }, [settings.theme, settings.accent]);

  useEffect(() => {
    ensurePomodoroReady(durations);
  }, [durations, timer.mode]);

  useEffect(() => {
    if (!timer.running) {
      setNow(Date.now());
      return;
    }
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [timer.running]);

  const isStopwatch = timer.mode === 'stopwatch';
  const total = timer.mode === 'stopwatch' ? 0 : durations[timer.mode];
  const remaining = pomodoroRemaining(timer, durations, now);
  const elapsedSec = stopwatchSeconds(timer, now);
  const displaySec = Math.floor(isStopwatch ? elapsedSec : remaining);
  const hh = Math.floor(displaySec / 3600);
  const mm = String(Math.floor((displaySec % 3600) / 60)).padStart(2, '0');
  const ss = String(displaySec % 60).padStart(2, '0');
  const timeText = isStopwatch && hh > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
  const progress = isStopwatch ? (elapsedSec % 3600) / 3600 : 1 - Math.max(0, Math.min(1, remaining / Math.max(1, total)));
  const ringColor = isStopwatch ? '#0ea5b7' : timer.mode === 'focus' ? 'var(--accent)' : '#0e9f76';

  const toggle = () => {
    if (timer.running) pauseTimer();
    else startTimer(durations);
  };

  const stopFlow = () => {
    const activeMs = workElapsedMs(getTimer(), Date.now());
    if (activeMs < 1000) {
      notify('Nothing recorded yet. Start the stopwatch first.');
      return;
    }
    if (activeMs < MIN_WORK_MS) {
      setShortConfirm('stopwatch');
      return;
    }
    const result = endStopwatch();
    if (!result) {
      notify('Nothing recorded yet. Start the stopwatch first.');
      return;
    }
    if (result.totalMs > 60 * 60_000) {
      setStopModal(result);
      return;
    }
    const minutes = saveStopwatch(addFocusSession, result, result.segments);
    notify(`Flow session saved · ${formatMinLabel(minutes)}`, 'success');
  };

  const skip = () => {
    if (timer.mode !== 'focus') {
      switchTimerMode('focus', durations);
      return;
    }
    const t = getTimer();
    const nowMs = Date.now();
    const active = workElapsedMs(t, nowMs);
    if (active < 1000) {
      switchTimerMode('short', durations);
      return;
    }
    if (active < MIN_WORK_MS) {
      setShortConfirm('focus');
      return;
    }
    const result = buildFocusResult(t, nowMs);
    if (result) {
      addFocusSession({
        minutes: Math.max(1, Math.round(result.totalMs / 60_000)),
        taskId: result.taskId ?? undefined,
        kind: 'pomodoro',
        startedAt: new Date(result.startedAt).toISOString(),
        endedAt: new Date(result.endedAt).toISOString(),
        segments: result.segments.map((seg) => ({ start: new Date(seg.start).toISOString(), end: new Date(seg.end).toISOString() })),
      });
    }
    const earnLong = t.cycle + 1 >= breakEvery;
    finishFocusSession(earnLong, durations, breakEvery, autoStart);
    notify(`Focus session saved. ${earnLong ? 'Long break' : 'Break'}${autoStart ? ' started' : ' ready'}.`, 'success');
  };

  const confirmShortStop = () => {
    const action = shortConfirm;
    setShortConfirm(null);
    if (action === 'stopwatch') {
      endStopwatch();
      notify('Session too short to be recorded. It was discarded.', 'warning');
    } else if (action === 'focus') {
      finishDiscardedFocus(durations, autoStart);
      notify(
        autoStart
          ? 'Session too short to be recorded. It was discarded. Short break started.'
          : 'Session too short to be recorded. It was discarded.',
        'warning',
      );
    }
  };

  const linked = data.tasks.find((t) => t.id === timer.taskId);
  const R = 92;
  const C = 2 * Math.PI * R;

  return (
    <div className="timer-popup">
      <TimerWatcher />
      <div className="tp-head">
        <span className="tp-brand"><Timer size={16} /> Tempo timer</span>
        <button className="btn btn-ghost btn-sm" onClick={() => { if (window.opener) window.opener.focus(); else window.location.href = window.location.pathname; }}>
          <ExternalLink size={14} /> Open Tempo
        </button>
      </div>

      <div className="tp-modes" role="tablist" aria-label="Timer mode">
        {(['focus', 'stopwatch'] as TimerMode[]).map((m) => (
          <button key={m} role="tab" aria-selected={timer.mode === m || (m === 'focus' && (timer.mode === 'short' || timer.mode === 'long'))} className={timer.mode === m || (m === 'focus' && (timer.mode === 'short' || timer.mode === 'long')) ? 'is-active' : ''} onClick={() => switchTimerMode(m, durations)}>
            {m === 'focus' ? 'Pomodoro' : 'Stopwatch'}
          </button>
        ))}
      </div>

      <div className="tp-ring-wrap">
        <svg width="220" height="220" viewBox="0 0 220 220" aria-hidden="true">
          <circle cx="110" cy="110" r={R} fill="none" stroke="var(--surface-3)" strokeWidth="9" />
          <circle cx="110" cy="110" r={R} fill="none" stroke={ringColor} strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, progress)))} transform="rotate(-90 110 110)" />
        </svg>
        <div className="tp-time-wrap">
          <span className="tp-mode">{MODE_LABEL[timer.mode]}</span>
          <strong className="tp-time">{timeText}</strong>
          <span className="tp-status">{timer.running ? (isStopwatch ? 'Recording flow' : 'Running') : 'Paused'}</span>
        </div>
      </div>

      {linked && <div className="tp-task">{linked.completed ? '✓ ' : ''}{linked.title}</div>}

      <div className="tp-controls">
        <button className="icon-btn" onClick={() => resetTimer(durations, breakEvery)} title="Reset" aria-label="Reset timer"><RotateCcw size={18} /></button>
        <button className="tp-main-btn" onClick={toggle} aria-label={timer.running ? 'Pause' : 'Start'}>
          {timer.running ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
          <span>{timer.running ? 'Pause' : 'Start'}</span>
        </button>
        {isStopwatch ? (
          <button className="icon-btn tp-stop-btn" onClick={stopFlow} disabled={!timer.running && elapsedSec < 1} title="Stop and save flow time" aria-label="Stop and save flow time"><Square size={16} fill="currentColor" /></button>
        ) : (
          <button className="icon-btn" onClick={skip} title={timer.mode === 'focus' ? 'Stop focus and go to break' : 'Skip break'} aria-label={timer.mode === 'focus' ? 'Stop focus and go to break' : 'Skip break'}><span aria-hidden="true">⏭</span></button>
        )}
      </div>

      <p className="tp-note">
        {isStopwatch ? 'Paused time is cut from the record. Sessions under 5 minutes are discarded. Sessions over 1 hour ask before saving.' : `Long break after ${breakEvery} focus ${breakEvery === 1 ? 'session' : 'sessions'} · ${focusMinutes} min focus.${autoStart ? ' Next session or break starts by itself.' : ''}`}
      </p>

      {stopModal && <StopwatchStopModal snapshot={stopModal} onClose={() => setStopModal(null)} />}
      {shortConfirm && (
        <ShortSessionModal
          detail={shortConfirm === 'stopwatch' ? 'The stopwatch will stop and nothing will be saved.' : autoStart ? 'The timer will move to your short break and start it.' : 'The timer will move to a short break.'}
          onKeep={() => setShortConfirm(null)}
          onStop={confirmShortStop}
        />
      )}
    </div>
  );
}
