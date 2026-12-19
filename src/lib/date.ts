import {
  addDays,
  differenceInCalendarDays,
  format,
  isSameDay,
  isToday,
  isTomorrow,
  isYesterday,
  parse,
  startOfWeek,
} from 'date-fns';

export const dateKey = (date: Date = new Date()): string => format(date, 'yyyy-MM-dd');

export const parseKey = (key: string): Date => parse(key, 'yyyy-MM-dd', new Date());

export const addDaysKey = (key: string, amount: number): string => dateKey(addDays(parseKey(key), amount));

export const shiftKey = (key: string, amount: number): string => addDaysKey(key, amount);

export const weekStartKey = (key: string, weekStartsOn = 1): string =>
  dateKey(startOfWeek(parseKey(key), { weekStartsOn: weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6 }));

export const daysBetween = (fromKey: string, toKey: string): number =>
  differenceInCalendarDays(parseKey(toKey), parseKey(fromKey));

export const prettyDay = (key: string, opts: { weekday?: boolean; year?: boolean } = {}): string => {
  const d = parseKey(key);
  const base = format(d, opts.weekday ? 'EEE, MMM d' : 'MMM d');
  return opts.year ? `${base}, ${format(d, 'yyyy')}` : base;
};

export const shortDate = (key?: string): string => {
  if (!key) return '';
  const d = parseKey(key);
  if (isToday(d)) return 'Today';
  if (isTomorrow(d)) return 'Tomorrow';
  if (isYesterday(d)) return 'Yesterday';
  if (Math.abs(differenceInCalendarDays(d, new Date())) < 7) return format(d, 'EEEE');
  return format(d, 'MMM d');
};

export const fullDate = (key: string): string => format(parseKey(key), 'EEEE, MMMM d');

export const prettyTime = (time?: string): string => {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${String(m ?? 0).padStart(2, '0')} ${suffix}`;
};

export const dateTime = (dateKeyStr?: string, time?: string): Date | null => {
  if (!dateKeyStr) return null;
  const [h, m] = (time || '00:00').split(':').map(Number);
  const d = parseKey(dateKeyStr);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};

export const greeting = (): string => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
};

export const monthMatrix = (year: number, month: number, weekStartsOn: number): Date[] => {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};

export const timeAgo = (iso: string): string => {
  const then = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return format(new Date(iso), 'MMM d');
};

export const isSameDateKey = (a?: string, b?: string): boolean => {
  if (!a || !b) return false;
  return isSameDay(parseKey(a), parseKey(b));
};

export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
