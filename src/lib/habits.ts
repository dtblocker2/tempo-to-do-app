import { addDays, endOfMonth, endOfWeek, endOfYear, startOfMonth, startOfWeek, startOfYear } from 'date-fns';
import type { Habit, HabitKind, HabitPeriod } from '../types';
import { addDaysKey, dateKey, parseKey } from './date';

export const habitKind = (h: Habit): HabitKind => h.kind ?? 'check';
export const habitPeriod = (h: Habit): HabitPeriod => h.period ?? 'daily';
export const isGoal = (h: Habit): boolean => habitPeriod(h) !== 'daily';

export const habitCountTarget = (h: Habit): number => {
  const raw = h.countTarget ?? 3;
  return h.unit ? Math.max(0.1, raw) : Math.max(1, Math.round(raw));
};
export const habitDurationTarget = (h: Habit): number => {
  const raw = h.durationTarget ?? 15;
  return h.unit ? Math.max(0.1, raw) : Math.max(1, Math.round(raw));
};
export const goalTarget = (h: Habit): number => Math.max(1, Math.round(h.target || 1));

/** First day a habit or goal exists, as a date key. Days before it are never counted or filled. */
export const habitStartKey = (habit: Habit): string => dateKey(new Date(habit.createdAt));

export const habitsOnDay = (habits: Habit[], key: string): Habit[] => {
  const dow = parseKey(key).getDay();
  return habits.filter((h) => key >= habitStartKey(h) && (isGoal(h) || h.schedule.includes(dow)));
};

/** Raw numeric value stored for a day (minutes, count, or 0/1). */
export const habitRawValue = (habit: Habit, key: string): number => {
  if (key < habitStartKey(habit)) return 0;
  const v = habit.log[key];
  if (typeof v === 'number') return v;
  return v ? 1 : 0;
};

/** True when the day is explicitly marked as failed (only used by default-done habits). */
export const isHabitFailed = (habit: Habit, key: string): boolean => key >= habitStartKey(habit) && habit.log[key] === false;

/**
 * Done state for one day.
 * - Goals: a day counts when an entry exists (boolean true or a positive number).
 * - Default-done check habits: done unless explicitly marked failed.
 * - Other habits: target reached for the recording style.
 */
export function isHabitDone(habit: Habit, key: string): boolean {
  if (key < habitStartKey(habit)) return false;
  const raw = habit.log[key];
  if (isGoal(habit)) return typeof raw === 'number' ? raw > 0 : !!raw;
  const kind = habitKind(habit);
  if (kind === 'count') return habitRawValue(habit, key) >= habitCountTarget(habit);
  if (kind === 'duration') return habitRawValue(habit, key) >= habitDurationTarget(habit);
  if (habit.defaultDone) return raw !== false;
  return !!raw;
}

/** Done only if the user (or seed data) explicitly recorded it. Used for goals. */
export const isGoalLogged = (habit: Habit, key: string): boolean => {
  if (key < habitStartKey(habit)) return false;
  const raw = habit.log[key];
  return typeof raw === 'number' ? raw > 0 : !!raw;
};

/** Value for a habit as shown on a day cell in the weekly tracker. */
export function habitDayLabel(habit: Habit, key: string): string {
  const kind = habitKind(habit);
  if (kind === 'count') {
    const v = habitRawValue(habit, key);
    if (v <= 0) return '';
    return habit.unit ? `${v}${habit.unit}` : `${Math.min(v, 99)}`;
  }
  if (kind === 'duration') {
    const v = habitRawValue(habit, key);
    if (v <= 0) return '';
    return habit.unit ? `${v}${habit.unit}` : `${v}m`;
  }
  return '';
}

export function habitGoalLabel(habit: Habit): string {
  const kind = habitKind(habit);
  if (kind === 'count') return habit.unit ? `${habitCountTarget(habit)} ${habit.unit} a day` : `${habitCountTarget(habit)}× a day`;
  if (kind === 'duration') return habit.unit ? `${habitDurationTarget(habit)} ${habit.unit} a day` : `${habitDurationTarget(habit)} min a day`;
  if (isGoal(habit)) return `${goalTarget(habit)}× a ${habitPeriod(habit).replace('ly', '')}`.replace('week', 'week').replace('month', 'month').replace('year', 'year');
  if (habit.defaultDone) return 'Done by default';
  return '';
}

/** Period bounds for a goal, as date keys. */
export function goalRange(period: HabitPeriod, today: string): { from: string; to: string } {
  const d = parseKey(today);
  const opts = { weekStartsOn: 1 as const };
  if (period === 'weekly') return { from: dateKey(startOfWeek(d, opts)), to: dateKey(endOfWeek(d, opts)) };
  if (period === 'monthly') return { from: dateKey(startOfMonth(d)), to: dateKey(endOfMonth(d)) };
  if (period === 'yearly') return { from: dateKey(startOfYear(d)), to: dateKey(endOfYear(d)) };
  return { from: today, to: today };
}

export function goalProgress(habit: Habit, today: string): { done: number; target: number; from: string; to: string } {
  const { from, to } = goalRange(habitPeriod(habit), today);
  let done = 0;
  const start = habitStartKey(habit);
  let cursor = start > from ? start : from;
  let guard = 0;
  while (cursor <= to && guard < 400) {
    if (isGoalLogged(habit, cursor)) done += 1;
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return { done, target: goalTarget(habit), from, to };
}

/** Current streak of done days for a daily habit. A default-done habit stops at its creation date. */
export function habitStreak(habit: Habit, today: string): number {
  if (isGoal(habit)) return 0;
  const start = habitStartKey(habit);
  let cursor = isHabitDone(habit, today) ? today : addDaysKey(today, -1);
  let count = 0;
  while (cursor >= start && isHabitDone(habit, cursor) && count < 5000) {
    count += 1;
    cursor = addDaysKey(cursor, -1);
  }
  return count;
}

/** All date keys in [from, to]. */
export function eachDayKey(from: string, to: string): string[] {
  const out: string[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 800) {
    out.push(cursor);
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return out;
}

/** Dates between two Date objects, inclusive, as keys. Used by exports. */
export const keysBetweenDates = (from: Date, to: Date): string[] => {
  const out: string[] = [];
  let d = addDays(from, 0);
  let guard = 0;
  while (d <= to && guard < 800) {
    out.push(dateKey(d));
    d = addDays(d, 1);
    guard += 1;
  }
  return out;
};
