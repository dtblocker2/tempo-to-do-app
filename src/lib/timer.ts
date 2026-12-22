import { useSyncExternalStore } from 'react';

export type TimerMode = 'focus' | 'short' | 'long' | 'stopwatch';

export interface TimerSegment {
  /** Epoch milliseconds. */
  start: number;
  end: number;
}

export interface TimerState {
  mode: TimerMode;
  running: boolean;
  /** Pomodoro modes: time when the current run ends. */
  endAt: number | null;
  /** Pomodoro modes: seconds left when paused or ready. */
  remaining: number;
  /** Stopwatch: seconds accumulated in completed segments. */
  elapsed: number;
  /** Start of the current running segment, or null. */
  runStartedAt: number | null;
  /** Completed active segments of the current session. Paused time is not included. */
  segments: TimerSegment[];
  taskId: string | null;
  cycle: number;
  /** First start time of the current stopwatch session. */
  sessionStart: number | null;
}

export interface TimerDurations {
  focus: number;
  short: number;
  long: number;
}

export interface StopwatchResult {
  segments: TimerSegment[];
  startedAt: number;
  endedAt: number;
  taskId: string | null;
  totalMs: number;
}

const TIMER_KEY = 'tempo.timer.v2';
const CHANNEL_NAME = 'tempo-timer';
const CLAIM_KEY = 'tempo.timer.claim';
const CLIENT_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const defaultState = (): TimerState => ({
  mode: 'focus',
  running: false,
  endAt: null,
  remaining: 0,
  elapsed: 0,
  runStartedAt: null,
  segments: [],
  taskId: null,
  cycle: 0,
  sessionStart: null,
});

function sanitize(raw: unknown): TimerState {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const s = raw as Partial<TimerState>;
  const modes: TimerMode[] = ['focus', 'short', 'long', 'stopwatch'];
  const segments = Array.isArray(s.segments)
    ? s.segments.filter((x): x is TimerSegment => !!x && Number.isFinite(x.start) && Number.isFinite(x.end) && x.end > x.start)
    : [];
  return {
    mode: s.mode && modes.includes(s.mode) ? s.mode : 'focus',
    running: !!s.running,
    endAt: typeof s.endAt === 'number' ? s.endAt : null,
    remaining: typeof s.remaining === 'number' && s.remaining > 0 ? s.remaining : 0,
    elapsed: typeof s.elapsed === 'number' && s.elapsed > 0 ? s.elapsed : 0,
    runStartedAt: typeof s.runStartedAt === 'number' ? s.runStartedAt : null,
    segments,
    taskId: typeof s.taskId === 'string' ? s.taskId : null,
    cycle: typeof s.cycle === 'number' && s.cycle >= 0 ? Math.round(s.cycle) : 0,
    sessionStart: typeof s.sessionStart === 'number' ? s.sessionStart : null,
  };
}

function readStored(): TimerState {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return defaultState();
    return sanitize(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

let state: TimerState = typeof window === 'undefined' ? defaultState() : readStored();
const listeners = new Set<() => void>();
let ticker: number | null = null;
let channel: BroadcastChannel | null = null;

function emit() {
  listeners.forEach((fn) => fn());
}

function ensureTicker() {
  if (typeof window === 'undefined') return;
  if (state.running && ticker === null) {
    ticker = window.setInterval(emit, 250);
  } else if (!state.running && ticker !== null) {
    window.clearInterval(ticker);
    ticker = null;
  }
}

function persist(broadcast = true) {
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify(state));
  } catch {
    // Storage can be full. The timer still runs in this tab.
  }
  if (broadcast) {
    try {
      channel?.postMessage({ type: 'sync', from: CLIENT_ID });
    } catch {
      // BroadcastChannel can fail in some private modes.
    }
  }
  ensureTicker();
  emit();
}

function setState(patch: Partial<TimerState>, broadcast = true) {
  state = { ...state, ...patch };
  persist(broadcast);
}

function syncFromStorage() {
  state = readStored();
  ensureTicker();
  emit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === TIMER_KEY) syncFromStorage();
  });
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; from?: string } | null;
      if (data?.type === 'sync' && data.from !== CLIENT_ID) syncFromStorage();
    };
  } catch {
    channel = null;
  }
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  ensureTicker();
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0 && ticker !== null) {
      window.clearInterval(ticker);
      ticker = null;
    }
  };
}

export const getTimer = (): TimerState => state;

export function useTimer(): TimerState {
  return useSyncExternalStore(subscribe, getTimer, getTimer);
}

/** Stopwatch seconds including the current running segment. */
export function stopwatchSeconds(t: TimerState, now = Date.now()): number {
  if (t.mode !== 'stopwatch') return 0;
  const live = t.running && t.runStartedAt ? (now - t.runStartedAt) / 1000 : 0;
  return Math.max(0, t.elapsed + live);
}

/** Pomodoro seconds left. */
export function pomodoroRemaining(t: TimerState, durations: TimerDurations, now = Date.now()): number {
  if (t.mode === 'stopwatch') return 0;
  if (t.running && t.endAt) return Math.max(0, Math.ceil((t.endAt - now) / 1000));
  const total = durations[t.mode];
  return t.remaining > 0 ? Math.min(t.remaining, total) : total;
}

export function startTimer(durations: TimerDurations) {
  const now = Date.now();
  if (state.mode === 'stopwatch') {
    if (state.running) return;
    setState({
      running: true,
      runStartedAt: now,
      sessionStart: state.sessionStart ?? now,
      endAt: null,
    });
    return;
  }
  if (state.running) return;
  const total = durations[state.mode];
  const remaining = state.remaining > 0 ? Math.min(state.remaining, total) : total;
  setState({
    running: true,
    remaining,
    endAt: now + remaining * 1000,
    runStartedAt: now,
    sessionStart: state.sessionStart ?? now,
  });
}

export function pauseTimer() {
  if (!state.running) return;
  const now = Date.now();
  const segments = [...state.segments];
  if (state.runStartedAt && now > state.runStartedAt) segments.push({ start: state.runStartedAt, end: now });
  if (state.mode === 'stopwatch') {
    const live = state.runStartedAt ? (now - state.runStartedAt) / 1000 : 0;
    setState({ running: false, runStartedAt: null, elapsed: state.elapsed + Math.max(0, live), segments, endAt: null });
    return;
  }
  const remaining = state.endAt ? Math.max(0, Math.ceil((state.endAt - now) / 1000)) : state.remaining;
  setState({ running: false, runStartedAt: null, endAt: null, remaining, segments });
}

export function resetTimer(durations: TimerDurations, breakEvery: number) {
  const fresh: Partial<TimerState> = {
    running: false,
    endAt: null,
    elapsed: 0,
    runStartedAt: null,
    segments: [],
    sessionStart: null,
    cycle: Math.max(0, Math.min(breakEvery - 1, state.cycle)),
  };
  if (state.mode !== 'stopwatch') fresh.remaining = durations[state.mode];
  setState(fresh);
}

export function switchTimerMode(mode: TimerMode, durations: TimerDurations) {
  setState({
    mode,
    running: false,
    endAt: null,
    remaining: mode === 'stopwatch' ? 0 : durations[mode],
    elapsed: 0,
    runStartedAt: null,
    segments: [],
    sessionStart: null,
  });
}

/** Make sure an idle pomodoro has a full remaining time. */
export function ensurePomodoroReady(durations: TimerDurations) {
  if (state.mode === 'stopwatch' || state.running) return;
  const total = durations[state.mode];
  if (state.remaining <= 0 || state.remaining > total) {
    setState({ remaining: total });
  }
}

export function setTimerTask(taskId: string | null) {
  setState({ taskId });
}

/** Start a short extra focus block (for example 5 more minutes) for the linked task. */
export function startExtraFocus(minutes: number, taskId: string | null) {
  const now = Date.now();
  const secs = Math.max(60, Math.round(minutes * 60));
  setState({
    mode: 'focus',
    running: true,
    endAt: now + secs * 1000,
    remaining: secs,
    elapsed: 0,
    runStartedAt: now,
    segments: [],
    sessionStart: now,
    taskId,
  });
}

export function setTimerCycle(cycle: number) {
  setState({ cycle });
}

/** A work session shorter than this is not recorded. */
export const MIN_WORK_MS = 5 * 60_000;

/** Active work milliseconds of the current work session (stopwatch or focus). Breaks count as zero. */
export function workElapsedMs(t: TimerState, now = Date.now()): number {
  if (t.mode === 'stopwatch') return Math.round(stopwatchSeconds(t, now) * 1000);
  if (t.mode !== 'focus') return 0;
  const segments = [...t.segments];
  if (t.running && t.runStartedAt) {
    const end = Math.min(now, t.endAt ?? now);
    if (end > t.runStartedAt) segments.push({ start: t.runStartedAt, end });
  }
  return segments.reduce((sum, seg) => sum + Math.max(0, seg.end - seg.start), 0);
}

/** Build a completed focus record from the live timer, or null when no work is recorded. */
export function buildFocusResult(t: TimerState, now = Date.now()): StopwatchResult | null {
  if (t.mode !== 'focus') return null;
  const segments = [...t.segments];
  if (t.running && t.runStartedAt) {
    const end = Math.min(now, t.endAt ?? now);
    if (end > t.runStartedAt) segments.push({ start: t.runStartedAt, end });
  }
  const totalMs = segments.reduce((sum, seg) => sum + Math.max(0, seg.end - seg.start), 0);
  if (totalMs < 1000) return null;
  const startedAt = t.sessionStart ?? segments[0]?.start ?? now - totalMs;
  return { segments, startedAt, endedAt: now, taskId: t.taskId, totalMs };
}

function autoRunPatch(mode: Exclude<TimerMode, 'stopwatch'>, durations: TimerDurations, now: number, start = true) {
  if (!start) return {};
  return {
    running: true,
    endAt: now + durations[mode] * 1000,
    remaining: durations[mode],
    runStartedAt: now,
    sessionStart: now,
  };
}

/** Called by the window that won the completion claim for a finished focus session. */
export function finishFocusSession(earnLong: boolean, durations: TimerDurations, breakEvery: number, autoStart = false) {
  const now = Date.now();
  const nextCycle = state.cycle + 1;
  const nextMode: TimerMode = earnLong ? 'long' : 'short';
  setState({
    mode: nextMode,
    running: false,
    endAt: null,
    remaining: durations[nextMode],
    elapsed: 0,
    runStartedAt: null,
    segments: [],
    sessionStart: null,
    cycle: earnLong ? 0 : Math.min(breakEvery - 1, nextCycle),
    ...autoRunPatch(nextMode, durations, now, autoStart),
  });
}

/** A focus session that was stopped before 5 minutes. Give a short break and keep the long-break count. */
export function finishDiscardedFocus(durations: TimerDurations, autoStart = false) {
  const now = Date.now();
  const nextMode = 'short' as const;
  setState({
    mode: nextMode,
    running: false,
    endAt: null,
    remaining: durations[nextMode],
    elapsed: 0,
    runStartedAt: null,
    segments: [],
    sessionStart: null,
    ...autoRunPatch(nextMode, durations, now, autoStart),
  });
}

/** Called by the window that won the completion claim for a finished break. */
export function finishBreak(durations: TimerDurations, autoStart = false) {
  const now = Date.now();
  setState({
    mode: 'focus',
    running: false,
    endAt: null,
    remaining: durations.focus,
    elapsed: 0,
    runStartedAt: null,
    segments: [],
    sessionStart: null,
    ...autoRunPatch('focus', durations, now, autoStart),
  });
}

/** End the stopwatch and return its work segments. Returns null when nothing meaningful was recorded. */
export function endStopwatch(): StopwatchResult | null {
  if (state.mode !== 'stopwatch') return null;
  const now = Date.now();
  const segments = [...state.segments];
  if (state.running && state.runStartedAt && now > state.runStartedAt) segments.push({ start: state.runStartedAt, end: now });
  const totalMs = segments.reduce((sum, s) => sum + (s.end - s.start), 0);
  const startedAt = state.sessionStart ?? segments[0]?.start ?? now;
  const taskId = state.taskId;
  setState({
    running: false,
    endAt: null,
    elapsed: 0,
    runStartedAt: null,
    segments: [],
    sessionStart: null,
  });
  if (totalMs < 1000) return null;
  return { segments, startedAt, endedAt: now, taskId, totalMs };
}

/** Active segments of the current pomodoro session, including the running piece. */
export function currentFocusSegments(t: TimerState, durations: TimerDurations): TimerSegment[] {
  const segments = [...t.segments];
  if (t.running && t.runStartedAt) {
    const end = t.endAt && t.mode !== 'stopwatch' ? t.endAt : Date.now();
    if (end > t.runStartedAt) segments.push({ start: t.runStartedAt, end: Math.min(end, Date.now()) });
  }
  const startedAt = t.sessionStart ?? segments[0]?.start ?? Date.now();
  return segments.length > 0 ? segments : [{ start: startedAt, end: startedAt + durations.focus * 1000 }];
}

/** Remove a time interval [cutStart, cutEnd] from the given work segments. */
export function trimSegments(segments: TimerSegment[], cutStart: number, cutEnd: number): TimerSegment[] {
  if (cutEnd <= cutStart) return segments;
  const out: TimerSegment[] = [];
  segments.forEach((s) => {
    if (s.end <= cutStart || s.start >= cutEnd) {
      out.push(s);
      return;
    }
    if (s.start < cutStart) out.push({ start: s.start, end: cutStart });
    if (s.end > cutEnd) out.push({ start: cutEnd, end: s.end });
  });
  return out.filter((s) => s.end - s.start > 500);
}

/** Returns true when this window is the first to claim a completion id. */
export function claimCompletion(id: string): boolean {
  try {
    const raw = localStorage.getItem(CLAIM_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { id?: string; token?: string };
      if (parsed.id === id) return false;
    }
    localStorage.setItem(CLAIM_KEY, JSON.stringify({ id, token: CLIENT_ID }));
    return true;
  } catch {
    return true;
  }
}

export function isStopwatchRunning(): boolean {
  return state.mode === 'stopwatch' && state.running;
}
