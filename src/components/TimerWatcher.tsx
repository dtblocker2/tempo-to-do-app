import { useEffect, useMemo, useRef } from 'react';
import { isNative, setDnd } from '../lib/android';
import { playChime } from '../lib/chime';
import { sendBrowserNotification } from '../lib/reminders';
import { announceFocusFinished } from '../lib/focusFinish';
import { useStore } from '../lib/store';
import { MIN_WORK_MS, claimCompletion, finishBreak, finishDiscardedFocus, finishFocusSession, getTimer, useTimer } from '../lib/timer';

/**
 * Watches the shared timer in the main window and in the popped-out window.
 * Exactly one window wins the completion claim and writes the session record.
 */
export function TimerWatcher() {
  const { data, addFocusSession, notify } = useStore();
  const timer = useTimer();
  const { focusMinutes, shortBreak, longBreak, longBreakEvery, timerSound, autoStartNext } = data.settings;
  const autoStart = !!autoStartNext;
  const breakEvery = Math.max(1, Math.min(12, Math.round(longBreakEvery || 4)));
  const durations = useMemo(
    () => ({ focus: Math.max(1, focusMinutes) * 60, short: Math.max(1, shortBreak) * 60, long: Math.max(1, longBreak) * 60 }),
    [focusMinutes, shortBreak, longBreak],
  );
  const firedRef = useRef<number | null>(null);
  const dndActiveRef = useRef(false);
  const dndWanted = !!data.settings.dndOnFocus && timer.running && timer.mode === 'focus';

  // Do Not Disturb while a focus session runs, when the user turned it on.
  useEffect(() => {
    if (!isNative()) return;
    let cancelled = false;
    if (dndWanted) {
      void setDnd(true).then((res) => {
        if (!cancelled && res.granted && res.active) dndActiveRef.current = true;
      });
    } else if (dndActiveRef.current) {
      dndActiveRef.current = false;
      void setDnd(false);
    }
    return () => {
      cancelled = true;
    };
  }, [dndWanted]);

  useEffect(() => {
    if (!timer.running || !timer.endAt || timer.mode === 'stopwatch') return;
    const endKey = timer.endAt;
    const tick = () => {
      if (Date.now() < endKey) return;
      if (firedRef.current === endKey) return;
      firedRef.current = endKey;
      if (!claimCompletion(`done-${endKey}`)) return;
      const t = getTimer();
      if (t.mode === 'focus') {
        const segs = t.segments.map((s) => ({ start: s.start, end: s.end }));
        if (t.runStartedAt && endKey > t.runStartedAt) segs.push({ start: t.runStartedAt, end: endKey });
        const totalMs = segs.reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0);
        const startedMs = t.sessionStart ?? segs[0]?.start ?? endKey - durations.focus * 1000;
        if (totalMs < MIN_WORK_MS) {
          finishDiscardedFocus(durations, autoStart);
          notify('Session too short to be recorded. It was discarded.', 'warning');
          playChime(timerSound);
          if (!isNative()) sendBrowserNotification('Session too short', 'Work under 5 minutes is not recorded. Take a short break.', 'tempo-focus');
          return;
        }
        const minutes = Math.max(1, Math.round(totalMs / 60_000));
        addFocusSession({
          minutes,
          taskId: t.taskId ?? undefined,
          kind: 'pomodoro',
          startedAt: new Date(startedMs).toISOString(),
          endedAt: new Date(endKey).toISOString(),
          segments: segs.map((s) => ({ start: new Date(s.start).toISOString(), end: new Date(s.end).toISOString() })),
        });
        announceFocusFinished({ taskId: t.taskId, kind: 'pomodoro', minutes });
        const nextCycle = t.cycle + 1;
        const earnLong = nextCycle >= breakEvery;
        finishFocusSession(earnLong, durations, breakEvery, autoStart);
        notify(
          earnLong
            ? `Focus session complete. Long break earned after ${breakEvery} ${breakEvery === 1 ? 'session' : 'sessions'}.${autoStart ? ' Break started.' : ''}`
            : `Focus session complete. Time to breathe.${autoStart ? ' Break started.' : ''}`,
          'success',
        );
        playChime(timerSound);
        if (!isNative()) {
          sendBrowserNotification('Focus session complete', earnLong ? 'Take a longer break. You earned it.' : 'Take a short break. Stretch your shoulders.', 'tempo-focus');
        }
      } else {
        finishBreak(durations, autoStart);
        notify(
          autoStart ? 'Break is over. Next focus session started.' : 'Break is over. Ready when you are.',
          'success',
        );
        playChime(timerSound);
        if (!isNative()) sendBrowserNotification('Break is over', 'Pick one small thing and begin.', 'tempo-focus');
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [timer.running, timer.endAt, timer.mode, timer.cycle, breakEvery, durations, timerSound, autoStart, addFocusSession, notify]);

  return null;
}
