import type { CountdownEvent, Repeat } from '../types';
import { dateKey, daysBetween, parseKey } from './date';

export interface CountdownTarget {
  /** Next occurrence for repeating moments, or the only occurrence for one-off moments. */
  target: Date;
  dateKey: string;
  time?: string;
  repeating: boolean;
  /** True when the moment does not repeat and its date and time already passed. */
  past: boolean;
}

export interface CountdownLabel {
  big: string;
  small: string;
  past: boolean;
  today: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function baseCountdownTarget(event: Pick<CountdownEvent, 'date' | 'time'>): Date {
  const base = parseKey(event.date);
  if (event.time) {
    const [h, m] = event.time.split(':').map(Number);
    base.setHours(h || 0, m || 0, 0, 0);
    return base;
  }
  base.setHours(23, 59, 59, 0);
  return base;
}

export function advanceRepeat(date: Date, repeat?: Repeat): Date {
  const next = new Date(date);
  switch (repeat) {
    case 'daily': next.setDate(next.getDate() + 1); break;
    case 'weekdays': do { next.setDate(next.getDate() + 1); } while (next.getDay() === 0 || next.getDay() === 6); break;
    case 'weekly': next.setDate(next.getDate() + 7); break;
    case 'monthly': next.setMonth(next.getMonth() + 1); break;
    case 'yearly': next.setFullYear(next.getFullYear() + 1); break;
    default: break;
  }
  return next;
}

export function nextCountdownTarget(
  event: Pick<CountdownEvent, 'date' | 'time' | 'repeat'>,
  now: Date = new Date(),
): CountdownTarget {
  const base = baseCountdownTarget(event);
  const repeating = !!event.repeat && event.repeat !== 'none';
  if (!repeating) {
    return { target: base, dateKey: event.date, time: event.time, repeating: false, past: base.getTime() <= now.getTime() };
  }
  let next = new Date(base);
  let guard = 0;
  while (next.getTime() <= now.getTime() && guard < 10000) {
    next = advanceRepeat(next, event.repeat);
    guard += 1;
  }
  return { target: next, dateKey: dateKey(next), time: event.time, repeating: true, past: false };
}

/**
 * Text for the countdown widget and cards.
 * - Repeating moment: always counts down to the next occurrence.
 * - One-off moment in the past: shows how many days passed since it happened.
 */
export function countdownLabel(
  event: Pick<CountdownEvent, 'date' | 'time' | 'repeat'>,
  now: Date = new Date(),
): CountdownLabel {
  const info = nextCountdownTarget(event, now);
  const todayKey = dateKey(now);

  if (info.past) {
    const since = daysBetween(info.dateKey, todayKey);
    if (since <= 0) return { big: 'Today', small: 'was the day', past: true, today: true };
    return { big: String(since), small: since === 1 ? 'day since' : 'days since', past: true, today: false };
  }

  if (info.dateKey === todayKey && !event.time) {
    return { big: 'Today', small: 'is the day', past: false, today: true };
  }

  const diff = info.target.getTime() - now.getTime();
  const days = event.time ? Math.floor(diff / 86_400_000) : daysBetween(todayKey, info.dateKey);
  if (days >= 1) {
    return { big: String(days), small: days === 1 ? 'day to go' : 'days to go', past: false, today: false };
  }
  if (!event.time) {
    return { big: 'Today', small: 'is the day', past: false, today: true };
  }
  const totalMinutes = Math.max(0, Math.floor(diff / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1) {
    return { big: `${hours}h ${pad(minutes)}m`, small: 'to go', past: false, today: false };
  }
  return { big: `${minutes}m`, small: 'to go', past: false, today: false };
}
