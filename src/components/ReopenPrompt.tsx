import { useEffect, useRef, useState } from 'react';
import { Ban, CalendarClock, Check, Clock, Play, Timer, X } from 'lucide-react';
import { addDaysKey, dateKey, daysBetween, prettyDay, prettyTime } from '../lib/date';
import { acknowledgeMissedReminders, findMissedReminders, REMINDER_POPUP_EVENT, type MissedReminder } from '../lib/reminders';
import { useStore } from '../lib/store';
import { getTimer, setTimerTask, startTimer, switchTimerMode, type TimerDurations } from '../lib/timer';
import { pickWelcomeSplash, type WelcomeSplash } from '../lib/welcomeMessages';
import { useUi } from '../lib/ui';
import { Modal } from './Modal';

const LAST_SEEN_KEY = 'tempo.lastSeen';
const SNOOZE_KEY = 'tempo.reopen.snooze';
/** Time used for "Reschedule all to tonight". */
const TONIGHT_TIME = '20:00';
const SNOOZE_MS = 30 * 60_000;

/**
 * Asks what to do with tasks that are due when the app opens again after it
 * was closed. Each task can start a Pomodoro or flow-time timer, be rescheduled
 * to any date and time, be completed, or be marked won't do. Bulk buttons handle
 * all tasks at once, and reminders missed while Tempo was closed are listed too.
 * A random message greets the user based on how much work is pending or completed.
 * If a focus timer is still running for a task, it also opens the reminder
 * popup for that task after the due list is closed.
 */
export function ReopenPrompt() {
  const { data, toggleTask, updateTask, markTaskWontDo, notify } = useStore();
  const { navigate } = useUi();
  const [open, setOpen] = useState(false);
  const [splash, setSplash] = useState<WelcomeSplash | null>(null);
  const [missed, setMissed] = useState<MissedReminder[]>([]);
  const [extra, setExtra] = useState<{ id: string; dueDate: string }[]>([]);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const startedRef = useRef(false);
  const snoozeTimerRef = useRef<number | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Keep the last time the app was open, so a relaunch can be told apart from a first start.
  useEffect(() => {
    const saveSeen = () => {
      try {
        localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
      } catch {
        // Storage can be blocked. The reopen prompt then stays off.
      }
    };
    saveSeen();
    window.addEventListener('pagehide', saveSeen);
    window.addEventListener('beforeunload', saveSeen);
    document.addEventListener('visibilitychange', saveSeen);
    const id = window.setInterval(saveSeen, 30_000);
    return () => {
      window.removeEventListener('pagehide', saveSeen);
      window.removeEventListener('beforeunload', saveSeen);
      document.removeEventListener('visibilitychange', saveSeen);
      window.clearInterval(id);
      if (snoozeTimerRef.current) window.clearTimeout(snoozeTimerRef.current);
    };
  }, []);

  const askRunningTask = () => {
    const timer = getTimer();
    if (!timer.running || !timer.taskId) return;
    if (timer.mode !== 'focus' && timer.mode !== 'stopwatch') return;
    const task = dataRef.current.tasks.find((t) => t.id === timer.taskId);
    if (!task || task.completed) return;
    const flow = timer.mode === 'stopwatch';
    const detail = {
      taskId: task.id,
      title: task.title,
      body: flow ? 'Flow time is still running for this task.' : 'Pomodoro is still running for this task.',
      location: task.location ?? null,
      running: true,
    };
    // Wait for the popup listener to be ready and for the due list to close.
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent(REMINDER_POPUP_EVENT, { detail }));
    }, 350);
  };

  /** Open the popup when due tasks or missed reminders exist. Returns true when it opened. */
  const openWelcome = (): boolean => {
    const today = dateKey();
    const tasks = dataRef.current.tasks;
    const dueNow = tasks.filter((t) => !t.completed && !t.wontDo && !!t.dueDate && t.dueDate <= today);
    const missedNow = findMissedReminders(dataRef.current);
    const futureMissed = missedNow.filter((m) => {
      const task = tasks.find((t) => t.id === m.taskId);
      return !!task && !task.completed && !task.wontDo && !!task.dueDate && task.dueDate > today;
    });
    if (dueNow.length === 0 && futureMissed.length === 0) return false;
    // These reminders are on the list now, so do not show them again next time.
    acknowledgeMissedReminders(missedNow);
    setMissed(missedNow);
    setExtra(
      Array.from(new Map(futureMissed.map((m) => [m.taskId, { id: m.taskId, dueDate: m.dueDate }])).values()),
    );
    const active = tasks.filter((t) => !t.completed && !t.wontDo);
    setSplash(
      pickWelcomeSplash({
        pending: active.length,
        overdue: active.filter((t) => !!t.dueDate && t.dueDate < today).length,
        dueToday: active.filter((t) => t.dueDate === today).length,
        completedToday: tasks.filter((t) => t.completed && !!t.completedAt && dateKey(new Date(t.completedAt)) === today).length,
        completedTotal: tasks.filter((t) => t.completed).length,
      }),
    );
    setOpen(true);
    return true;
  };

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let lastSeen = 0;
    try {
      lastSeen = Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
    } catch {
      lastSeen = 0;
    }
    // First ever start: no due list. A running timer still gets its reminder questions.
    if (lastSeen <= 0) {
      askRunningTask();
      return;
    }
    let snoozeUntil = 0;
    try {
      snoozeUntil = Number(localStorage.getItem(SNOOZE_KEY) || 0) || 0;
    } catch {
      snoozeUntil = 0;
    }
    const wait = snoozeUntil - Date.now();
    if (wait > 0) {
      // The user chose "Remind me later". Wait, then ask again.
      snoozeTimerRef.current = window.setTimeout(() => {
        snoozeTimerRef.current = null;
        try { localStorage.removeItem(SNOOZE_KEY); } catch { /* ignore */ }
        if (!openWelcome()) askRunningTask();
      }, wait);
    } else if (!openWelcome()) {
      askRunningTask();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = dateKey();
  const tomorrow = addDaysKey(today, 1);
  const listMap = new Map(data.lists.map((l) => [l.id, l]));
  const missedMap = new Map<string, MissedReminder>();
  for (const m of missed) if (!missedMap.has(m.taskId)) missedMap.set(m.taskId, m);
  const missedFor = (task: { id: string; dueDate?: string }) => {
    const m = missedMap.get(task.id);
    if (!m || m.dueDate !== task.dueDate) return null;
    if (!task.dueDate) return null;
    return m;
  };
  const isExtra = (task: { id: string; dueDate?: string }) =>
    extra.some((e) => e.id === task.id && e.dueDate === task.dueDate);
  const promptTasks = data.tasks
    .filter((t) => !t.completed && !t.wontDo && !!t.dueDate && (t.dueDate <= today || isExtra(t)))
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') || a.order - b.order);
  const missedShown = promptTasks.filter((t) => missedFor(t)).length;

  const close = () => {
    setOpen(false);
    setRescheduleId(null);
    askRunningTask();
  };

  const snooze = () => {
    const until = Date.now() + SNOOZE_MS;
    try { localStorage.setItem(SNOOZE_KEY, String(until)); } catch { /* ignore */ }
    if (snoozeTimerRef.current) window.clearTimeout(snoozeTimerRef.current);
    snoozeTimerRef.current = window.setTimeout(() => {
      snoozeTimerRef.current = null;
      try { localStorage.removeItem(SNOOZE_KEY); } catch { /* ignore */ }
      if (!openWelcome()) askRunningTask();
    }, SNOOZE_MS);
    setOpen(false);
    setRescheduleId(null);
    askRunningTask();
    notify('We will remind you again in 30 minutes.', 'default');
  };

  const doneAll = () => {
    const tasks = promptTasks;
    tasks.forEach((t) => toggleTask(t.id));
    notify(tasks.length === 1 ? 'Task done' : `${tasks.length} tasks done`, 'success');
    setRescheduleId(null);
  };

  const rescheduleAll = (date: string, time?: string) => {
    const tasks = promptTasks;
    if (tasks.length === 0) return;
    for (const task of tasks) {
      const diff = task.dueDate ? daysBetween(task.dueDate, date) : 0;
      updateTask(task.id, {
        dueDate: date,
        dueTime: time ?? task.dueTime,
        ...(task.startDate ? { startDate: addDaysKey(task.startDate, diff) } : {}),
        ...(task.endDate ? { endDate: addDaysKey(task.endDate, diff) } : {}),
      });
    }
    notify(
      `${tasks.length === 1 ? '1 task' : `${tasks.length} tasks`} rescheduled to ${prettyDay(date)}${time ? `, ${prettyTime(time)}` : ''}`,
      'success',
    );
    setRescheduleId(null);
  };

  const startReschedule = (taskId: string, defaultDate: string, defaultTime: string) => {
    setRescheduleId(taskId);
    setRescheduleDate(defaultDate || tomorrow);
    setRescheduleTime(defaultTime || '');
  };

  const saveReschedule = (taskId: string, title: string) => {
    const date = rescheduleDate;
    if (!date) {
      notify('Pick a date to reschedule this task.', 'warning');
      return;
    }
    const task = data.tasks.find((t) => t.id === taskId);
    if (!task) return;
    const diff = task.dueDate ? daysBetween(task.dueDate, date) : 0;
    updateTask(task.id, {
      dueDate: date,
      dueTime: rescheduleTime || undefined,
      ...(task.startDate ? { startDate: addDaysKey(task.startDate, diff) } : {}),
      ...(task.endDate ? { endDate: addDaysKey(task.endDate, diff) } : {}),
    });
    notify(
      `Rescheduled “${title}” to ${prettyDay(date)}${rescheduleTime ? `, ${prettyTime(rescheduleTime)}` : ''}`,
      'success',
    );
    setRescheduleId(null);
  };

  const startFocus = (taskId: string, title: string, kind: 'focus' | 'stopwatch') => {
    const durations: TimerDurations = {
      focus: Math.max(1, data.settings.focusMinutes) * 60,
      short: Math.max(1, data.settings.shortBreak) * 60,
      long: Math.max(1, data.settings.longBreak) * 60,
    };
    const cur = getTimer();
    const sameMode = cur.running && cur.taskId === taskId && ((kind === 'focus' && cur.mode === 'focus') || (kind === 'stopwatch' && cur.mode === 'stopwatch'));
    if (!sameMode) {
      switchTimerMode(kind, durations);
      setTimerTask(taskId);
      startTimer(durations);
    }
    notify(
      sameMode
        ? `${kind === 'focus' ? 'Pomodoro' : 'Flow time'} keeps running for “${title}”`
        : `${kind === 'focus' ? 'Pomodoro' : 'Flow time'} started for “${title}”`,
      'success',
    );
    setOpen(false);
    setRescheduleId(null);
    navigate({ kind: 'focus' });
  };

  if (!open) return null;

  return (
    <Modal
      title="Welcome back"
      subtitle={
        <span className="reopen-sub">
          {splash && <span className={`reopen-splash reopen-splash--${splash.color}`}>{splash.text}</span>}
          <span>
            {promptTasks.length === 1
              ? '1 task needs your attention. What do you want to do with it?'
              : `${promptTasks.length} tasks need your attention. What do you want to do with them?`}
          </span>
          {missedShown > 0 && (
            <span className="reopen-missed-note">
              {missedShown === 1
                ? '1 reminder was missed while Tempo was closed.'
                : `${missedShown} reminders were missed while Tempo was closed.`}
            </span>
          )}
        </span>
      }
      onClose={close}
      size="md"
      className="reopen-prompt"
    >
      <div className="reopen-body">
        {promptTasks.length > 0 && (
          <div className="reopen-bulk">
            {promptTasks.length > 1 && (
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={doneAll}>
                  <Check size={14} /> Done all
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => rescheduleAll(tomorrow)}
                  title={`Move all ${promptTasks.length} tasks to tomorrow`}
                >
                  <CalendarClock size={14} /> All to tomorrow
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => rescheduleAll(today, TONIGHT_TIME)}
                  title={`Set all tasks for today at ${prettyTime(TONIGHT_TIME)}`}
                >
                  <Clock size={14} /> All to tonight
                </button>
              </>
            )}
            <button type="button" className="btn btn-ghost btn-sm reopen-later" onClick={snooze} title="Ask again in 30 minutes">
              <Clock size={14} /> Remind me later
            </button>
          </div>
        )}
        {promptTasks.length === 0 ? (
          <p className="reopen-empty"><Check size={16} /> All due tasks are handled.</p>
        ) : (
          <div className="reopen-list">
            {promptTasks.map((task) => {
              const list = listMap.get(task.listId);
              const overdue = !!task.dueDate && task.dueDate < today;
              const missedInfo = missedFor(task);
              const rescheduling = rescheduleId === task.id;
              return (
                <div key={task.id} className={`reopen-item ${list?.chore ? 'is-chore' : ''}`}>
                  <div className="reopen-item-info">
                    <strong>{task.title}</strong>
                    <span className={`reopen-meta ${missedInfo ? 'is-missed' : overdue ? 'is-overdue' : ''}`}>
                      {missedInfo
                        ? `Missed reminder · due ${prettyDay(task.dueDate!)}${task.dueTime ? `, ${prettyTime(task.dueTime)}` : ''}`
                        : overdue
                          ? `Overdue · ${prettyDay(task.dueDate!)}${task.dueTime ? ` · ${prettyTime(task.dueTime)}` : ''}`
                          : `Due today${task.dueTime ? ` · ${prettyTime(task.dueTime)}` : ''}`}
                      {list ? ` · ${list.name}` : ''}
                    </span>
                  </div>
                  <div className="reopen-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => toggleTask(task.id)}>
                      <Check size={14} /> Done
                    </button>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => startFocus(task.id, task.title, 'focus')}
                      title={`Start a Pomodoro for “${task.title}”`}
                    >
                      <Timer size={14} /> Pomodoro
                    </button>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => startFocus(task.id, task.title, 'stopwatch')}
                      title={`Start flow time for “${task.title}”`}
                    >
                      <Play size={14} /> Flow time
                    </button>
                    <button
                      type="button"
                      className={`btn btn-soft btn-sm ${rescheduling ? 'is-active' : ''}`}
                      onClick={() => (rescheduling ? setRescheduleId(null) : startReschedule(task.id, tomorrow, task.dueTime ?? ''))}
                      title={`Reschedule “${task.title}” to another date or time`}
                    >
                      <CalendarClock size={14} /> Reschedule
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => markTaskWontDo(task.id)}>
                      <Ban size={14} /> Not doing
                    </button>
                  </div>
                  {rescheduling && (
                    <div className="reopen-reschedule">
                      <label className="reopen-reschedule-field">
                        <span>Date</span>
                        <input
                          type="date"
                          className="field"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          aria-label={`New date for “${task.title}”`}
                        />
                      </label>
                      <label className="reopen-reschedule-field">
                        <span>Time (optional)</span>
                        <input
                          type="time"
                          className="field"
                          value={rescheduleTime}
                          onChange={(e) => setRescheduleTime(e.target.value)}
                          aria-label={`New time for “${task.title}”`}
                        />
                      </label>
                      <div className="reopen-reschedule-buttons">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRescheduleId(null)}>
                          Cancel
                        </button>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => saveReschedule(task.id, task.title)}>
                          <Check size={14} /> Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="reopen-foot">
          <button type="button" className="btn btn-ghost" onClick={close}>
            <X size={15} /> Keep them as they are
          </button>
        </div>
      </div>
    </Modal>
  );
}
