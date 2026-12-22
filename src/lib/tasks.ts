import { addDays, addMonths, addWeeks, addYears, format, getDay } from 'date-fns';
import type { CustomFilter, Priority, Repeat, Task } from '../types';
import { addDaysKey, dateKey, dateTime, daysBetween, parseKey, prettyTime } from './date';

export const uid = (prefix = 'id'): string => {
  const raw = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${raw}`;
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  none: 'No priority',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const PRIORITY_COLOR: Record<Priority, string> = {
  none: '#a3a9ba',
  low: '#4f8ef7',
  medium: '#e6a23c',
  high: '#e5534b',
};

export const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 };

export const REPEAT_LABEL: Record<Repeat, string> = {
  none: 'Does not repeat',
  daily: 'Every day',
  weekdays: 'Every weekday (Mon–Fri)',
  weekly: 'Every week',
  monthly: 'Every month',
  yearly: 'Every year',
};

export const REMINDER_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'At time' },
  { value: 5, label: '5 min before' },
  { value: 10, label: '10 min before' },
  { value: 30, label: '30 min before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
];

export const repeatShort = (repeat: Repeat): string => {
  switch (repeat) {
    case 'daily':
      return 'Daily';
    case 'weekdays':
      return 'Weekdays';
    case 'weekly':
      return 'Weekly';
    case 'monthly':
      return 'Monthly';
    case 'yearly':
      return 'Yearly';
    default:
      return '';
  }
};

export const repeatEveryValue = (value?: number): number => {
  const n = Math.round(Number(value) || 1);
  return Math.max(1, Math.min(365, n));
};

export const repeatUnit = (repeat: Repeat): string => {
  switch (repeat) {
    case 'daily':
      return 'day';
    case 'weekdays':
      return 'weekday';
    case 'weekly':
      return 'week';
    case 'monthly':
      return 'month';
    case 'yearly':
      return 'year';
    default:
      return '';
  }
};

/** Short label such as “Every 3 days”. */
export const repeatSummary = (repeat: Repeat, every?: number): string => {
  if (repeat === 'none') return '';
  const n = repeatEveryValue(every);
  if (repeat === 'weekdays') return n === 1 ? 'Every weekday' : `Every ${n} weekdays`;
  const unit = repeatUnit(repeat);
  return n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
};

export const nextRepeatKey = (repeat: Repeat, fromKey: string, every = 1, repeatDays?: number[]): string => {
  const from = parseKey(fromKey);
  const n = repeatEveryValue(every);
  switch (repeat) {
    case 'daily':
      return dateKey(addDays(from, n));
    case 'weekdays': {
      let next = addDays(from, 1);
      let weekday = 1;
      while (getDay(next) === 0 || getDay(next) === 6) next = addDays(next, 1);
      while (weekday < n) {
        next = addDays(next, 1);
        while (getDay(next) === 0 || getDay(next) === 6) next = addDays(next, 1);
        weekday += 1;
      }
      return dateKey(next);
    }
    case 'weekly': {
      // When weekdays are chosen (for example every Monday), use the next chosen weekday.
      if (repeatDays && repeatDays.length > 0) {
        const allowed = new Set(repeatDays);
        let next = addDays(from, 1);
        for (let i = 0; i < 370; i += 1) {
          if (allowed.has(getDay(next))) return dateKey(next);
          next = addDays(next, 1);
        }
      }
      return dateKey(addWeeks(from, n));
    }
    case 'monthly':
      return dateKey(addMonths(from, n));
    case 'yearly':
      return dateKey(addYears(from, n));
    default:
      return fromKey;
  }
};

/**
 * The next repeat date after `afterKey`. Missed repeats are skipped over so the
 * next task always lands in the future (or after the moved occurrence).
 */
export const nextRepeatDateKey = (repeat: Repeat, baseKey: string, every: number, afterKey: string, repeatDays?: number[]): string => {
  if (repeat === 'none') return baseKey;
  let next = nextRepeatKey(repeat, baseKey, every, repeatDays);
  let guard = 0;
  while (next <= afterKey && guard < 2000) {
    next = nextRepeatKey(repeat, next, every, repeatDays);
    guard += 1;
  }
  return next;
};

export const REPEAT_DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type RepeatLimitTask = Pick<Task, 'repeat' | 'repeatEvery' | 'repeatDays' | 'repeatUntil' | 'repeatCount' | 'repeatIndex'>;

/** True when a repeat date is past the end date or past the repeat count. */
export const repeatLimitReached = (
  task: Pick<Task, 'repeatUntil' | 'repeatCount' | 'repeatIndex'>,
  date: string,
  index: number,
): boolean => {
  if (task.repeatUntil && date > task.repeatUntil) return true;
  if (task.repeatCount !== undefined && task.repeatCount > 0 && index > task.repeatCount) return true;
  return false;
};

/**
 * Next occurrence after `afterKey`. Returns null when the repeat has reached
 * its end date or its total count.
 */
export const nextRepeatForTask = (
  task: RepeatLimitTask,
  baseKey: string,
  afterKey: string,
): { date: string; index: number } | null => {
  if (task.repeat === 'none') return null;
  const date = nextRepeatDateKey(task.repeat, baseKey, repeatEveryValue(task.repeatEvery), afterKey, task.repeatDays);
  const index = (task.repeatIndex ?? 1) + 1;
  if (repeatLimitReached(task, date, index)) return null;
  return { date, index };
};

/**
 * True when this task repeats on `key`. Returns the date and occurrence index.
 * A task repeats on its due date and every later repeat date. Past dates are
 * not counted, so a task that is overdue shows its next future occurrence.
 */
export const repeatOccurrenceOn = (
  task: Pick<Task, 'repeat' | 'repeatEvery' | 'repeatDays' | 'repeatUntil' | 'repeatCount' | 'repeatIndex' | 'repeatExceptions' | 'dueDate' | 'repeatAnchorDate'>,
  key: string,
): { date: string; index: number } | null => {
  if (task.repeat === 'none') return null;
  const start = task.dueDate ?? task.repeatAnchorDate;
  if (!start || key < start) return null;
  let date = start;
  let index = task.repeatIndex ?? 1;
  let guard = 0;
  while (date < key && guard < 20000) {
    if (repeatLimitReached(task, date, index)) return null;
    date = nextRepeatKey(task.repeat, date, repeatEveryValue(task.repeatEvery), task.repeatDays);
    index += 1;
    guard += 1;
  }
  if (date !== key) return null;
  if (repeatLimitReached(task, date, index)) return null;
  // A date edited or deleted on its own is hidden from the series.
  if (task.repeatExceptions?.includes(date)) return null;
  return { date, index };
};

/** All repeat dates of a task inside [fromKey, toKey], starting at its current due date. */
export const repeatOccurrencesBetween = (
  task: Pick<Task, 'repeat' | 'repeatEvery' | 'repeatDays' | 'repeatUntil' | 'repeatCount' | 'repeatIndex' | 'repeatExceptions' | 'dueDate' | 'repeatAnchorDate'>,
  fromKey: string,
  toKey: string,
): { date: string; index: number }[] => {
  if (task.repeat === 'none') return [];
  let date = task.dueDate ?? task.repeatAnchorDate;
  if (!date) return [];
  let index = task.repeatIndex ?? 1;
  const out: { date: string; index: number }[] = [];
  let guard = 0;
  while (guard < 20000 && date <= toKey) {
    if (repeatLimitReached(task, date, index)) break;
    if (date >= fromKey && !task.repeatExceptions?.includes(date)) out.push({ date, index });
    date = nextRepeatKey(task.repeat, date, repeatEveryValue(task.repeatEvery), task.repeatDays);
    index += 1;
    guard += 1;
  }
  return out;
};

/** Short repeat summary that includes chosen weekdays. */
export const repeatDaysSummary = (repeat: Repeat, every?: number, repeatDays?: number[]): string => {
  if (repeat === 'weekly' && repeatDays && repeatDays.length > 0) {
    const names = [...repeatDays].sort((a, b) => a - b).map((d) => REPEAT_DAY_LABELS[d] ?? '').filter(Boolean);
    const n = repeatEveryValue(every);
    return `${n > 1 ? `Every ${n} weeks on` : 'Every'} ${names.join(', ')}`;
  }
  return repeatSummary(repeat, every);
};

export const taskDueAt = (task: Task): Date | null => dateTime(task.dueDate, task.dueTime);

export interface TaskTimeWindow {
  startDate?: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
}

/**
 * Build a task patch for a start/end time window. The due date follows the end
 * when present, so reminders still fire at the right moment.
 */
export function buildTaskTimePatch(window: TaskTimeWindow): Partial<Task> {
  const startDate = window.startDate || window.endDate || undefined;
  const endDate = window.endDate || window.startDate || undefined;
  const startTime = window.startTime || undefined;
  const endTime = window.endTime || undefined;
  const dueDate = endDate ?? startDate;
  const dueTime = endTime ?? (endDate && startDate && endDate !== startDate ? undefined : startTime) ?? undefined;
  return {
    startDate,
    startTime,
    endDate,
    endTime,
    dueDate,
    dueTime,
    ...(dueDate ? {} : { reminders: [], location: null, constantReminder: false }),
  };
}

/** Time text for a task row: start – end when both exist, otherwise the due time. */
export function taskTimeLabel(task: Pick<Task, 'startTime' | 'endTime' | 'dueTime'>): string {
  if (task.startTime && task.endTime) return `${prettyTime(task.startTime)} – ${prettyTime(task.endTime)}`;
  return task.dueTime ? prettyTime(task.dueTime) : '';
}

export const isOverdue = (task: Task, todayKey = dateKey()): boolean => {
  if (task.completed || !task.dueDate) return false;
  if (task.dueDate < todayKey) return true;
  if (task.dueDate === todayKey && task.dueTime) {
    const at = dateTime(task.dueDate, task.dueTime);
    return !!at && at.getTime() < Date.now();
  }
  return false;
};

export const taskMatchesFilter = (task: Task, filter: CustomFilter, todayKey = dateKey()): boolean => {
  if (filter.status === 'active' && task.completed) return false;
  if (filter.status === 'completed' && !task.completed) return false;
  if (filter.priority !== 'any' && task.priority !== filter.priority) return false;
  if (filter.listIds.length > 0 && !filter.listIds.includes(task.listId)) return false;
  if (filter.tags.length > 0 && !filter.tags.some((tag) => task.tags.some((t) => t.toLowerCase() === tag.toLowerCase()))) return false;

  const weekEnd = addDaysKey(todayKey, 6);
  switch (filter.due) {
    case 'today':
      if (!task.dueDate || task.dueDate > todayKey) return false;
      break;
    case 'week':
      if (!task.dueDate || task.dueDate < todayKey || task.dueDate > weekEnd) return false;
      break;
    case 'overdue':
      if (task.completed || !task.dueDate || task.dueDate >= todayKey) return false;
      break;
    case 'no-date':
      if (task.dueDate) return false;
      break;
    default:
      break;
  }
  return true;
};

export const sortTasks = (tasks: Task[], mode: 'smart' | 'time' | 'priority' | 'created' | 'manual' = 'smart'): Task[] => {
  const copy = [...tasks];
  if (mode === 'manual') {
    copy.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
    return copy;
  }
  copy.sort((a, b) => {
    if (mode === 'priority') {
      const p = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (p !== 0) return p;
    }
    if (mode === 'created') return b.createdAt.localeCompare(a.createdAt);
    if (mode === 'time') {
      const at = a.dueTime ?? '99:99';
      const bt = b.dueTime ?? '99:99';
      if (at !== bt) return at.localeCompare(bt);
    }
    if (a.dueDate !== b.dueDate) {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      if (mode === 'smart' || mode === 'time') return a.dueDate.localeCompare(b.dueDate);
    }
    if (mode === 'smart') {
      const p = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (p !== 0) return p;
    }
    const at = a.dueTime ?? '99:99';
    const bt = b.dueTime ?? '99:99';
    if (at !== bt) return at.localeCompare(bt);
    return a.order - b.order;
  });
  return copy;
};

export const subtaskProgress = (task: Task): number => {
  if (!task.subtasks.length) return 0;
  return Math.round((task.subtasks.filter((s) => s.done).length / task.subtasks.length) * 100);
};

export const newSubtask = (title: string) => ({ id: uid('sub'), title, done: false });

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch));

export const icsEscape = (value: string): string => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

export const buildIcs = (tasks: Task[], listNames: Record<string, string>): string => {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tempo//Tasks//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Tempo Tasks'];
  const stamp = format(new Date(), "yyyyMMdd'T'HHmmss");
  tasks
    .filter((t) => !t.completed && t.dueDate)
    .forEach((t) => {
      const start = parseKey(t.dueDate!);
      if (t.dueTime) {
        const [h, m] = t.dueTime.split(':').map(Number);
        start.setHours(h, m, 0, 0);
      }
      const minutes = t.durationMin ?? (t.dueTime ? 30 : 60);
      const end = new Date(start.getTime() + minutes * 60_000);
      const fmt = t.dueTime ? "yyyyMMdd'T'HHmmss" : 'yyyyMMdd';
      const endFmt = t.dueTime ? "yyyyMMdd'T'HHmmss" : 'yyyyMMdd';
      const endDate = t.dueTime ? end : new Date(start.getTime() + 24 * 60 * 60_000);
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${t.id}@tempo.app`);
      lines.push(`DTSTAMP:${stamp}Z`);
      lines.push(`DTSTART;VALUE=DATE-TIME:${format(start, fmt)}`);
      lines.push(`DTEND;VALUE=DATE-TIME:${format(endDate, endFmt)}`);
      lines.push(`SUMMARY:${icsEscape(t.title)}`);
      lines.push(`DESCRIPTION:${icsEscape(`${listNames[t.listId] ?? 'Tasks'}${t.notes ? `\n\n${t.notes}` : ''}`)}`);
      lines.push('END:VEVENT');
    });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
};

export const taskGroupKey = (task: Task, todayKey: string, tomorrowKey: string): 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'someday' => {
  if (!task.dueDate) return 'someday';
  if (task.dueDate < todayKey) return 'overdue';
  if (task.dueDate === todayKey) return 'today';
  if (task.dueDate === tomorrowKey) return 'tomorrow';
  return 'upcoming';
};

export const dueBucket = (task: Task, todayKey: string): 'overdue' | 'today' | 'upcoming' | 'someday' => {
  if (!task.dueDate) return 'someday';
  if (task.dueDate < todayKey) return 'overdue';
  if (task.dueDate === todayKey) return 'today';
  return 'upcoming';
};

export const relativeDays = (fromKey: string, toKey: string): number => daysBetween(fromKey, toKey);
