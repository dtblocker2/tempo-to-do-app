import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3, Check, ChevronDown, Coffee, Gauge, Maximize2, Pause, Play, Plus, RotateCcw, Settings2, SkipForward, Square, Timer, Trash2, Zap, X } from 'lucide-react';
import { addDaysKey, dateKey, prettyDay, prettyTime } from '../lib/date';
import { announceFocusFinished } from '../lib/focusFinish';
import { FullScreenTimer } from '../components/FullScreenTimer';
import { ListGlyph } from '../components/ListIcon';
import { formatMinLabel } from '../lib/layers';
import { getDndAccess, isNative, openDndSettings } from '../lib/android';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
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
  setTimerCycle,
  setTimerTask,
  startTimer,
  stopwatchSeconds,
  switchTimerMode,
  useTimer,
  workElapsedMs,
  type StopwatchResult,
  type TimerMode,
} from '../lib/timer';
import { StopwatchStopModal, saveStopwatch } from '../components/StopwatchStopModal';
import { ShortSessionModal } from '../components/ShortSessionModal';
import { FocusSessionModal } from '../components/FocusSessionModal';
import { Modal } from '../components/Modal';

const RING_R = 126;
const RING_C = 2 * Math.PI * RING_R;

const MODE_LABEL: Record<TimerMode, string> = { focus: 'Focus', short: 'Short break', long: 'Long break', stopwatch: 'Flow time' };

export function FocusView() {
  const { data, addFocusSession, deleteFocusSession, toggleTask, updateSettings, notify } = useStore();
  const { openModal } = useUi();
  const today = dateKey();
  const timer = useTimer();
  const mode = timer.mode;
  const { focusMinutes, shortBreak, longBreak, longBreakEvery } = data.settings;
  const breakEvery = Math.max(1, Math.min(12, Math.round(longBreakEvery || 4)));

  const durations = useMemo(
    () => ({ focus: Math.max(1, focusMinutes) * 60, short: Math.max(1, shortBreak) * 60, long: Math.max(1, longBreak) * 60 }),
    [focusMinutes, shortBreak, longBreak],
  );

  const [now, setNow] = useState(() => Date.now());
  const [showTune, setShowTune] = useState(false);
  const [stopModal, setStopModal] = useState<StopwatchResult | null>(null);
  const [shortConfirm, setShortConfirm] = useState<'stopwatch' | 'focus' | 'reset' | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [taskMenuOpen, setTaskMenuOpen] = useState(false);
  const [fsOpen, setFsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number; width: number; maxHeight: number; up: boolean } | null>(null);
  const taskTriggerRef = useRef<HTMLButtonElement>(null);
  const [dnd, setDndState] = useState({ granted: false, active: false });
  const autoStart = !!data.settings.autoStartNext;

  // Re-check Do Not Disturb access when the user returns from phone settings.
  useEffect(() => {
    if (!isNative()) return;
    let alive = true;
    const refresh = () => {
      void getDndAccess().then((res) => {
        if (alive && isNative()) setDndState(res);
      });
    };
    refresh();
    const onFocus = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [showTune]);

  // Keep the displayed count in sync while the timer runs.
  useEffect(() => {
    if (!timer.running) {
      setNow(Date.now());
      return;
    }
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [timer.running]);

  useEffect(() => {
    ensurePomodoroReady(durations);
  }, [durations, mode]);

  useEffect(() => {
    if (timer.cycle > breakEvery - 1) setTimerCycle(breakEvery - 1);
  }, [breakEvery, timer.cycle]);

  const isStopwatch = mode === 'stopwatch';
  const total = isStopwatch ? 0 : durations[mode];
  const remaining = pomodoroRemaining(timer, durations, now);
  const elapsedSec = stopwatchSeconds(timer, now);
  const displaySec = Math.floor(isStopwatch ? elapsedSec : remaining);
  const hh = Math.floor(displaySec / 3600);
  const mm = String(Math.floor((displaySec % 3600) / 60)).padStart(2, '0');
  const ss = String(displaySec % 60).padStart(2, '0');
  const timeText = isStopwatch ? (hh > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`) : `${mm}:${ss}`;
  const progress = isStopwatch
    ? (elapsedSec % 3600) / 3600
    : Math.max(0, Math.min(1, remaining / Math.max(1, total)));
  const ringColor = isStopwatch ? '#0ea5b7' : mode === 'focus' ? 'var(--accent)' : '#0e9f76';

  const hasSession = isStopwatch ? elapsedSec >= 1 || timer.running : remaining < total || timer.running;
  const statusText = timer.running
    ? isStopwatch
      ? 'Recording flow — paused time will be cut'
      : mode === 'focus'
        ? 'In flow — one thing at a time'
        : 'Resting — let your mind wander'
    : hasSession
      ? isStopwatch
        ? 'Paused — pauses are removed from the record'
        : 'Paused — pick up where you left off'
      : isStopwatch
        ? 'No breaks. Press start and work in flow.'
        : mode === 'focus'
          ? 'Ready when you are'
          : 'Ready for a break';

  const fromKey = addDaysKey(today, -7);
  const toKey = addDaysKey(today, 7);
  const taskDate = (t: (typeof data.tasks)[number]) => t.startDate ?? t.dueDate ?? '';
  const taskStart = (t: (typeof data.tasks)[number]) => t.startTime ?? t.dueTime ?? '';
  const activeTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => !t.completed && !t.wontDo)
        .filter((t) => {
          const d = t.startDate ?? t.dueDate ?? '';
          return d !== '' && d >= fromKey && d <= toKey;
        })
        .sort((a, b) => (a.startDate ?? a.dueDate ?? '').localeCompare(b.startDate ?? b.dueDate ?? '') || (a.startTime ?? a.dueTime ?? '99:99').localeCompare(b.startTime ?? b.dueTime ?? '99:99') || a.order - b.order),
    [data.tasks, fromKey, toKey],
  );
  const selectedTask = data.tasks.find((t) => t.id === timer.taskId);
  const selectedList = selectedTask ? data.lists.find((l) => l.id === selectedTask.listId) : undefined;

  const sessionsToday = useMemo(
    () => data.focusSessions.filter((s) => dateKey(new Date(s.endedAt)) === today),
    [data.focusSessions, today],
  );
  const minutesToday = sessionsToday.reduce((sum, s) => sum + s.minutes, 0);
  const flowToday = sessionsToday.filter((s) => s.kind === 'stopwatch');
  const pomodoroToday = sessionsToday.filter((s) => s.kind !== 'stopwatch');
  const flowMinutesToday = flowToday.reduce((sum, s) => sum + s.minutes, 0);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 6)), [today]);
  const weekMinutes = useMemo(
    () =>
      weekDays.map((key) =>
        data.focusSessions.filter((s) => dateKey(new Date(s.endedAt)) === key).reduce((sum, s) => sum + s.minutes, 0),
      ),
    [data.focusSessions, weekDays],
  );
  const maxMinutes = Math.max(30, ...weekMinutes);
  const allSessions = useMemo(
    () => [...data.focusSessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt)),
    [data.focusSessions],
  );
  const recentSessions = allSessions.slice(0, 8);

  const switchMode = (next: TimerMode) => switchTimerMode(next, durations);

  const toggle = () => {
    if (timer.running) pauseTimer();
    else startTimer(durations);
  };

  const storeReset = () => {
    const active = workElapsedMs(getTimer(), Date.now());
    if ((mode === 'focus' || mode === 'stopwatch') && active >= 1000 && active < MIN_WORK_MS) {
      setShortConfirm('reset');
      return;
    }
    resetTimer(durations, breakEvery);
  };

  const saveFocusFromTimer = (now: number): number => {
    const t = getTimer();
    const result = buildFocusResult(t, now);
    if (!result || result.totalMs < MIN_WORK_MS) return 0;
    const minutes = Math.max(1, Math.round(result.totalMs / 60_000));
    addFocusSession({
      minutes,
      taskId: result.taskId ?? undefined,
      kind: 'pomodoro',
      startedAt: new Date(result.startedAt).toISOString(),
      endedAt: new Date(result.endedAt).toISOString(),
      segments: result.segments.map((s) => ({ start: new Date(s.start).toISOString(), end: new Date(s.end).toISOString() })),
    });
    return minutes;
  };

  const stopFlow = () => {
    const now = Date.now();
    const activeMs = workElapsedMs(getTimer(), now);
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
    announceFocusFinished({ taskId: result.taskId, kind: 'stopwatch', minutes });
  };

  const stopFocus = () => {
    const t = getTimer();
    const now = Date.now();
    const active = workElapsedMs(t, now);
    if (active < 1000) {
      switchMode('short');
      return;
    }
    if (active < MIN_WORK_MS) {
      setShortConfirm('focus');
      return;
    }
    const minutes = saveFocusFromTimer(now);
    const nextCycle = t.cycle + 1;
    const earnLong = nextCycle >= breakEvery;
    finishFocusSession(earnLong, durations, breakEvery, autoStart);
    notify(
      earnLong
        ? `Focus session saved. Long break${autoStart ? ' started' : ' earned'}.`
        : `Focus session saved${autoStart ? ' · Break started' : ''}.`,
      'success',
    );
    if (minutes > 0) announceFocusFinished({ taskId: t.taskId, kind: 'pomodoro', minutes });
  };

  const skip = () => {
    if (mode === 'focus') stopFocus();
    else if (mode === 'short' || mode === 'long') switchMode('focus');
  };

  const confirmShortStop = () => {
    const action = shortConfirm;
    setShortConfirm(null);
    if (!action) return;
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
    } else {
      if (getTimer().mode === 'stopwatch') endStopwatch();
      resetTimer(durations, breakEvery);
      notify('Session too short to be recorded. It was discarded.', 'warning');
    }
  };

  const removeSession = (id: string, label: string) => {
    if (!window.confirm(`Remove ${label} from your focus history?`)) return;
    deleteFocusSession(id);
    notify('Focus session removed', 'success');
  };

  return (
    <div className="tool-page focus-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-actions">
            <button className="btn btn-ghost" onClick={() => setFsOpen(true)}><Maximize2 size={16} /> Full screen</button>
            <button className="btn btn-ghost" onClick={() => setShowTune((v) => !v)}><Settings2 size={16} /> Tune</button>
            <button className="btn btn-ghost" onClick={() => openModal({ type: 'settings', tab: 'timeline' })}><Gauge size={16} /> Timeline layers</button>
          </div>
        </div>
      </div>

      <div className="tool-content">
        {showTune && (
          <div className="focus-tune panel">
            <label>
              <span>Focus</span>
              <input type="number" min={1} max={180} className="field" value={focusMinutes} onChange={(e) => updateSettings({ focusMinutes: Math.max(1, Math.min(180, Number(e.target.value) || 1)) })} />
              <em>min</em>
            </label>
            <label>
              <span>Short break</span>
              <input type="number" min={1} max={60} className="field" value={shortBreak} onChange={(e) => updateSettings({ shortBreak: Math.max(1, Math.min(60, Number(e.target.value) || 1)) })} />
              <em>min</em>
            </label>
            <label>
              <span>Long break</span>
              <input type="number" min={1} max={90} className="field" value={longBreak} onChange={(e) => updateSettings({ longBreak: Math.max(1, Math.min(90, Number(e.target.value) || 1)) })} />
              <em>min</em>
            </label>
            <label>
              <span>Long break after</span>
              <input type="number" min={1} max={12} className="field" value={breakEvery} onChange={(e) => updateSettings({ longBreakEvery: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })} />
              <em>focus sessions</em>
            </label>
            <label className="focus-dnd-toggle focus-auto-toggle">
              <input
                type="checkbox"
                checked={autoStart}
                onChange={(e) => updateSettings({ autoStartNext: e.target.checked })}
              />
              <span>Auto-start next session or break</span>
            </label>
            <label className="focus-dnd-toggle focus-auto-toggle">
              <input
                type="checkbox"
                checked={data.settings.showSeconds !== false}
                onChange={(e) => updateSettings({ showSeconds: e.target.checked })}
              />
              <span>Show seconds in full screen timer</span>
            </label>
            <label className="focus-dnd-toggle">
              <input
                type="checkbox"
                checked={!!data.settings.dndOnFocus}
                onChange={(e) => {
                  updateSettings({ dndOnFocus: e.target.checked });
                  if (e.target.checked && isNative() && !dnd.granted) {
                    notify('Allow Do Not Disturb for Tempo so focus sessions can silence alerts.', 'warning');
                    void openDndSettings();
                  }
                }}
              />
              <span>Do Not Disturb during focus</span>
              {!!data.settings.dndOnFocus && isNative() && !dnd.granted && (
                <button className="link-btn" onClick={() => void openDndSettings()}>Allow</button>
              )}
            </label>
          </div>
        )}

        <div className="focus-layout">
          <section className={`focus-card panel ${timer.running ? 'is-running' : ''} mode-${mode}`}>
            <span className="focus-orb focus-orb-a" />
            <span className="focus-orb focus-orb-b" />
            <button className="btn btn-ghost btn-sm focus-popout-btn" onClick={() => setFsOpen(true)} title="Open the full screen timer">
              <Maximize2 size={14} /> Full screen
            </button>

            <div className="focus-tabs focus-tabs-2" role="tablist" aria-label="Timer mode">
              <button role="tab" aria-selected={!isStopwatch} className={!isStopwatch ? 'is-active' : ''} onClick={() => { if (isStopwatch) switchMode('focus'); }}>
                Pomodoro
              </button>
              <button role="tab" aria-selected={isStopwatch} className={isStopwatch ? 'is-active' : ''} onClick={() => { if (!isStopwatch) switchMode('stopwatch'); }}>
                Flow time
              </button>
            </div>

            <div className="focus-ring-wrap">
              <svg width="300" height="300" viewBox="0 0 300 300" className="focus-ring" aria-hidden="true">
                <circle cx="150" cy="150" r={RING_R} fill="none" stroke="var(--surface-3)" strokeWidth="10" />
                <circle
                  cx="150"
                  cy="150"
                  r={RING_R}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={RING_C}
                  strokeDashoffset={RING_C * (1 - progress)}
                  transform="rotate(-90 150 150)"
                  className="focus-ring-progress"
                />
              </svg>
              <div className="focus-time-wrap">
                <span className="focus-mode-label">{MODE_LABEL[mode]}</span>
                <div className="focus-time" aria-live="off">{timeText}</div>
                <span className="focus-status"><i className={timer.running ? 'is-live' : ''} />{statusText}</span>
              </div>
            </div>

            <div className="focus-task-link">
              <label>Now focusing on</label>
              <div className="focus-task-picker">
                <button
                  type="button"
                  ref={taskTriggerRef}
                  className="focus-task-trigger"
                  onClick={() => {
                    if (taskMenuOpen) { setTaskMenuOpen(false); return; }
                    const rect = taskTriggerRef.current?.getBoundingClientRect();
                    const vh = window.innerHeight;
                    const spaceBelow = rect ? vh - rect.bottom - 12 : 300;
                    const spaceAbove = rect ? rect.top - 12 : 300;
                    const up = spaceBelow < 220 && spaceAbove > spaceBelow;
                    const maxHeight = Math.max(140, Math.min(340, up ? spaceAbove : spaceBelow));
                    if (rect) {
                      setMenuPos({
                        left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
                        top: up ? Math.max(8, rect.top - maxHeight - 6) : rect.bottom + 6,
                        width: rect.width,
                        maxHeight,
                        up,
                      });
                    }
                    setTaskMenuOpen(true);
                  }}
                  aria-haspopup="listbox"
                  aria-expanded={taskMenuOpen}
                >
                  {selectedTask ? (
                    <span className="focus-task-summary">
                      <strong>{selectedTask.title}</strong>
                      {selectedList && (
                        <span className="focus-task-sub">
                          <em style={{ color: selectedList.color }}><ListGlyph name={selectedList.icon} size={12} /> {selectedList.name}</em>
                          <b>{(selectedTask.startDate ?? selectedTask.dueDate) ? prettyDay(selectedTask.startDate ?? selectedTask.dueDate!) : ''}{taskStart(selectedTask) ? ` · ${prettyTime(taskStart(selectedTask))}` : ''}{selectedTask.durationMin ? ` · ${formatMinLabel(selectedTask.durationMin)}` : ''}</b>
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="focus-task-empty">No task linked — just focus</span>
                  )}
                  <ChevronDown size={16} />
                </button>
                {taskMenuOpen && createPortal(
                  <div
                    className="focus-task-menu"
                    role="listbox"
                    style={menuPos ? { position: 'fixed', left: menuPos.left, top: menuPos.top, width: menuPos.width, maxHeight: menuPos.maxHeight, zIndex: 5000 } : { position: 'fixed', zIndex: 5000, left: 12, right: 12, top: 90, maxHeight: '50vh' }}
                  >
                    <button
                      type="button"
                      className={`focus-task-option ${!timer.taskId ? 'is-active' : ''}`}
                      onClick={() => { setTimerTask(null); setTaskMenuOpen(false); }}
                    >
                      <span className="focus-task-option-name">No task linked — just focus</span>
                    </button>
                    {activeTasks.length === 0 && <p className="focus-task-none">No open tasks from the last 7 days to the next 7 days.</p>}
                    {activeTasks.map((t) => {
                      const list = data.lists.find((l) => l.id === t.listId);
                      const date = taskDate(t);
                      const time = taskStart(t);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="option"
                          aria-selected={timer.taskId === t.id}
                          className={`focus-task-option ${timer.taskId === t.id ? 'is-active' : ''}`}
                          onClick={() => { setTimerTask(t.id); setTaskMenuOpen(false); }}
                        >
                          <span className="focus-task-option-name">{t.title}</span>
                          <span className="focus-task-option-sub">
                            {list && <em style={{ color: list.color }}><ListGlyph name={list.icon} size={11} /> {list.name}</em>}
                            <b>{date ? prettyDay(date) : ''}{time ? ` ${prettyTime(time)}` : ''}{t.durationMin ? ` · ${formatMinLabel(t.durationMin)}` : ''}</b>
                          </span>
                        </button>
                      );
                    })}
                  </div>,
                  document.body,
                )}
              </div>
              {selectedTask && !selectedTask.completed && (
                <button className="btn btn-soft btn-sm focus-done-btn" onClick={() => { toggleTask(selectedTask.id); setTimerTask(null); }}>
                  <Check size={14} /> Mark task done
                </button>
              )}
              {selectedTask?.completed && <span className="focus-task-done">Task completed — nice work.</span>}
            </div>

            <div className="focus-controls">
              <button className="icon-btn focus-side-btn" onClick={storeReset} title="Reset timer" aria-label="Reset timer"><RotateCcw size={18} /></button>
              <button className="focus-main-btn" onClick={toggle} aria-label={timer.running ? 'Pause timer' : 'Start timer'}>
                {timer.running ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
                <span>{timer.running ? 'Pause' : hasSession ? 'Resume' : isStopwatch ? 'Start stopwatch' : mode === 'focus' ? 'Start focus' : 'Start break'}</span>
              </button>
              {isStopwatch ? (
                <button className="icon-btn focus-side-btn focus-stop-btn" onClick={stopFlow} disabled={!timer.running && elapsedSec < 1} title="Stop and save flow time" aria-label="Stop and save flow time">
                  <Square size={17} fill="currentColor" />
                </button>
              ) : (
                <button className="icon-btn focus-side-btn" onClick={skip} title={mode === 'focus' ? 'Stop focus and go to break' : 'Skip break'} aria-label={mode === 'focus' ? 'Stop focus and go to break' : 'Skip break'}><SkipForward size={18} /></button>
              )}
            </div>
          </section>

          <div className="focus-side">
            <section className="panel focus-stats-card">
              <div className="side-head">
                <h3><Timer size={16} /> Today</h3>
                <span className="pill pill-accent">{formatMinLabel(minutesToday)}</span>
              </div>
              <div className="focus-today-grid focus-today-grid-3">
                <div>
                  <strong>{formatMinLabel(minutesToday)}</strong>
                  <span>Total focus today</span>
                </div>
                <div>
                  <strong>{pomodoroToday.length}</strong>
                  <span>Pomodoros done</span>
                </div>
                <div>
                  <strong>{formatMinLabel(flowMinutesToday)}</strong>
                  <span>Flow time ({flowToday.length})</span>
                </div>
              </div>
              <div className="session-dots" aria-label={`${timer.cycle} of ${breakEvery} focus sessions done toward a long break`}>
                {Array.from({ length: breakEvery }, (_, i) => (
                  <span key={i} className={i < timer.cycle ? 'is-filled' : ''}>{i < timer.cycle ? <Check size={13} /> : i + 1}</span>
                ))}
                <em>{timer.cycle === 0 ? `Long break after ${breakEvery} ${breakEvery === 1 ? 'session' : 'sessions'}` : `${breakEvery - timer.cycle} to a long break`}</em>
              </div>
            </section>

            <section className="panel focus-week-card">
              <div className="side-head">
                <h3><BarChart3 size={16} /> This week</h3>
                <span className="side-muted">{weekMinutes.reduce((a, b) => a + b, 0)} min</span>
              </div>
              <div className="mini-bars" role="img" aria-label="Focus minutes for the last seven days">
                {weekDays.map((key, i) => (
                  <div key={key} className={`mini-bar-col ${key === today ? 'is-today' : ''}`} title={`${prettyDay(key)}: ${weekMinutes[i]} min`}>
                    <span className="mini-bar-val">{weekMinutes[i] || ''}</span>
                    <div className="mini-bar-track">
                      <div className="mini-bar-fill" style={{ height: `${Math.max(4, (weekMinutes[i] / maxMinutes) * 100)}%` }} />
                    </div>
                    <span className="mini-bar-label">{new Intl.DateTimeFormat('en-US', { weekday: 'narrow' }).format(new Date(`${key}T12:00:00`))}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="panel focus-recent-card">
              <div className="side-head focus-sessions-head">
                <h3><Coffee size={16} /> Recent sessions</h3>
                <div className="focus-session-actions">
                  <button className="link-btn" onClick={() => setAddOpen(true)}><Plus size={13} /> Add session</button>
                  {allSessions.length > 0 && (
                    <button className="link-btn" onClick={() => setHistoryOpen(true)}>View all ({allSessions.length})</button>
                  )}
                </div>
              </div>
              {recentSessions.length === 0 ? (
                <p className="side-empty">No focus sessions yet.</p>
              ) : (
                <ul className="focus-recent-list">
                  {recentSessions.map((s) => {
                    const task = data.tasks.find((t) => t.id === s.taskId);
                    const ended = new Date(s.endedAt);
                    const isFlow = s.kind === 'stopwatch';
                    return (
                      <li key={s.id}>
                        <span className="recent-dot" style={isFlow ? { background: '#e3f6f8', color: '#0ea5b7' } : undefined}>{isFlow ? <Gauge size={12} /> : <Zap size={12} />}</span>
                        <div>
                          <strong>{task?.title ?? (isFlow ? 'Flow session' : 'Open focus session')}</strong>
                          <span>{isFlow ? 'Stopwatch' : 'Pomodoro'} · {prettyDay(dateKey(ended))} · {prettyTime(`${String(ended.getHours()).padStart(2, '0')}:${String(ended.getMinutes()).padStart(2, '0')}`)}</span>
                        </div>
                        <em>{s.minutes} min</em>
                        <button
                          type="button"
                          className="focus-session-del"
                          title="Remove this session"
                          aria-label={`Remove ${s.minutes} minute ${isFlow ? 'stopwatch' : 'pomodoro'} session`}
                          onClick={() => removeSession(s.id, `${s.minutes} min ${isFlow ? 'stopwatch' : 'pomodoro'} session`)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <button className="link-btn focus-all-link" onClick={() => openModal({ type: 'settings', tab: 'notifications' })}>
                Reminder settings
              </button>
            </section>
          </div>
        </div>
      </div>

      {fsOpen && <FullScreenTimer onClose={() => setFsOpen(false)} />}
      {stopModal && <StopwatchStopModal snapshot={stopModal} onClose={() => setStopModal(null)} />}
      {shortConfirm && (
        <ShortSessionModal
          detail={
            shortConfirm === 'stopwatch'
              ? 'The stopwatch will stop and nothing will be saved.'
              : shortConfirm === 'focus'
                ? autoStart
                  ? 'The timer will move to your short break and start it.'
                  : 'The timer will move to a short break.'
                : 'The timer will be reset and nothing will be saved.'
          }
          onKeep={() => setShortConfirm(null)}
          onStop={confirmShortStop}
        />
      )}
      {addOpen && <FocusSessionModal onClose={() => setAddOpen(false)} />}
      {historyOpen && (
        <Modal title="Focus sessions" subtitle={`${allSessions.length} recorded work sessions. Breaks are never recorded.`} onClose={() => setHistoryOpen(false)} size="md">
          <div className="focus-history-body">
            {allSessions.length === 0 ? (
              <p className="side-empty">No focus sessions yet.</p>
            ) : (
              <ul className="focus-history-list">
                {allSessions.map((s) => {
                  const task = data.tasks.find((t) => t.id === s.taskId);
                  const ended = new Date(s.endedAt);
                  const isFlow = s.kind === 'stopwatch';
                  return (
                    <li key={s.id}>
                      <span className="recent-dot" style={isFlow ? { background: '#e3f6f8', color: '#0ea5b7' } : undefined}>{isFlow ? <Gauge size={12} /> : <Zap size={12} />}</span>
                      <div>
                        <strong>{task?.title ?? (isFlow ? 'Flow session' : 'Open focus session')}</strong>
                        <span>{isFlow ? 'Stopwatch' : 'Pomodoro'} · {prettyDay(dateKey(ended))} · {prettyTime(`${String(ended.getHours()).padStart(2, '0')}:${String(ended.getMinutes()).padStart(2, '0')}`)}</span>
                      </div>
                      <em>{s.minutes} min</em>
                      <button
                        type="button"
                        className="focus-session-del"
                        title="Remove this session"
                        aria-label={`Remove ${s.minutes} minute ${isFlow ? 'stopwatch' : 'pomodoro'} session`}
                        onClick={() => removeSession(s.id, `${s.minutes} min ${isFlow ? 'stopwatch' : 'pomodoro'} session`)}
                      >
                        <X size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="modal-actions-row">
              <div className="modal-actions-left">
                <button type="button" className="btn btn-soft btn-sm" onClick={() => { setHistoryOpen(false); setAddOpen(true); }}><Plus size={14} /> Add session</button>
              </div>
              <div className="modal-actions-right">
                <button type="button" className="btn btn-primary" onClick={() => setHistoryOpen(false)}>Done</button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
