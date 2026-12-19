import type { CalendarFeed, Task } from '../types';
import { dateKey } from './date';
import { uid } from './tasks';

/**
 * Small iCalendar (.ics) reader. It reads VEVENT blocks, simple RRULE repeats
 * (daily, weekly, monthly, yearly with interval, count, until and by-day) and
 * turns them into dated occurrences. It is made for calendars that are shared
 * as read-only links (Google Calendar, Outlook, Apple Calendar and similar).
 */

export interface IcsOccurrence {
  uid: string;
  title: string;
  dateKey: string;
  time?: string;
  endDateKey?: string;
  endTime?: string;
  location?: string;
  description?: string;
  /** Stable key for one occurrence of a repeating event. */
  occurrenceKey: string;
  allDay: boolean;
}

interface IcsDate {
  dateKey: string;
  time?: string;
  ms: number;
  allDay: boolean;
}

interface RawEvent {
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  start: IcsDate;
  end?: IcsDate;
  rrule?: string;
  exdates: Set<string>;
}

const pad = (n: number) => String(n).padStart(2, '0');

function unfold(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length > 0) out[out.length - 1] += line.slice(1);
    else out.push(line);
  }
  return out;
}

function unescapeText(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDate(value: string, params: string): IcsDate | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const allDay = !m[4] || /VALUE=DATE(?:[;:]|$)/i.test(params);
  if (allDay) {
    const key = `${m[1]}-${m[2]}-${m[3]}`;
    return { dateKey: key, ms: new Date(year, month - 1, day).getTime(), allDay: true };
  }
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] ?? 0);
  const date = m[7]
    ? new Date(Date.UTC(year, month - 1, day, hour, minute, second))
    : new Date(year, month - 1, day, hour, minute, second);
  return {
    dateKey: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    ms: date.getTime(),
    allDay: false,
  };
}

function parseEvents(text: string): RawEvent[] {
  const events: RawEvent[] = [];
  let current: Partial<RawEvent> & { exdates?: Set<string> } | null = null;
  let inEvent = false;

  for (const rawLine of unfold(text)) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    if (/^BEGIN:VEVENT$/i.test(line)) {
      current = { exdates: new Set<string>() };
      inEvent = true;
      continue;
    }
    if (/^END:VEVENT$/i.test(line)) {
      if (current && current.start) {
        events.push({
          uid: current.uid || uid('ics'),
          summary: current.summary?.trim() || 'Calendar event',
          description: current.description,
          location: current.location,
          start: current.start,
          end: current.end,
          rrule: current.rrule,
          exdates: current.exdates ?? new Set<string>(),
        });
      }
      current = null;
      inEvent = false;
      continue;
    }
    if (!inEvent || !current) continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const head = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const parts = head.split(';');
    const name = parts[0].toUpperCase();
    const params = parts.slice(1).join(';');
    switch (name) {
      case 'UID':
        current.uid = value.trim();
        break;
      case 'SUMMARY':
        current.summary = unescapeText(value);
        break;
      case 'DESCRIPTION':
        current.description = unescapeText(value);
        break;
      case 'LOCATION':
        current.location = unescapeText(value);
        break;
      case 'DTSTART': {
        const parsed = parseIcsDate(value, params);
        if (parsed) current.start = parsed;
        break;
      }
      case 'DTEND': {
        const parsed = parseIcsDate(value, params);
        if (parsed && current.start) current.end = parsed;
        break;
      }
      case 'DURATION': {
        if (current.start && !current.end) {
          const dm = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(value.trim());
          if (dm) {
            const ms = ((Number(dm[1] ?? 0) * 7 + Number(dm[2] ?? 0)) * 86400 + Number(dm[3] ?? 0) * 3600 + Number(dm[4] ?? 0) * 60 + Number(dm[5] ?? 0)) * 1000;
            if (ms > 0) {
              const end = new Date(current.start.ms + ms);
              current.end = {
                dateKey: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`,
                time: current.start.allDay ? undefined : `${pad(end.getHours())}:${pad(end.getMinutes())}`,
                ms: end.getTime(),
                allDay: current.start.allDay,
              };
            }
          }
        }
        break;
      }
      case 'RRULE':
        current.rrule = value.trim();
        break;
      case 'EXDATE': {
        value.split(',').forEach((part) => {
          // Each part can carry its own TZID or VALUE params only on the first item.
          const item = part.includes(':') ? part.slice(part.indexOf(':') + 1) : part;
          const parsed = parseIcsDate(item, params);
          if (parsed) current!.exdates!.add(parsed.time ? `${parsed.dateKey}T${parsed.time}` : parsed.dateKey);
        });
        break;
      }
      default:
        break;
    }
  }
  return events;
}

interface ParsedRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  count?: number;
  until?: number;
  byDay: number[];
  valid: boolean;
}

const WEEKDAY: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function parseRule(rrule: string): ParsedRule {
  const rule: ParsedRule = { freq: 'DAILY', interval: 1, byDay: [], valid: false };
  rrule.split(';').forEach((part) => {
    const [rawKey, rawValue] = part.split('=');
    if (!rawKey || !rawValue) return;
    const key = rawKey.trim().toUpperCase();
    const value = rawValue.trim().toUpperCase();
    if (key === 'FREQ' && (value === 'DAILY' || value === 'WEEKLY' || value === 'MONTHLY' || value === 'YEARLY')) {
      rule.freq = value;
      rule.valid = true;
    } else if (key === 'INTERVAL') {
      rule.interval = Math.max(1, Math.min(366, Number(value) || 1));
    } else if (key === 'COUNT') {
      rule.count = Math.max(1, Number(value) || 1);
    } else if (key === 'UNTIL') {
      const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?(Z)?$/.exec(value);
      if (m) {
        const y = Number(m[1]);
        const mo = Number(m[2]);
        const d = Number(m[3]);
        const hh = Number(m[4] ?? 23);
        const mm = Number(m[5] ?? 59);
        const ss = Number(m[6] ?? 59);
        rule.until = m[7] ? Date.UTC(y, mo - 1, d, hh, mm, ss) : new Date(y, mo - 1, d, hh, mm, ss).getTime();
      }
    } else if (key === 'BYDAY') {
      rule.byDay = value
        .split(',')
        .map((token) => WEEKDAY[token.slice(-2).replace(/^[+-]?\d+/, '')] ?? -1)
        .filter((n) => n >= 0);
    }
  });
  return rule;
}

function dateAt(key: string, time?: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  const [hh, mm] = (time ?? '00:00').split(':').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

function keyOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function timeOf(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function occurrenceFrom(start: Date, event: RawEvent, occurrenceKey: string): IcsOccurrence {
  const out: IcsOccurrence = {
    uid: event.uid,
    title: event.summary,
    dateKey: keyOf(start),
    time: event.start.allDay ? undefined : timeOf(start),
    location: event.location,
    description: event.description,
    occurrenceKey,
    allDay: event.start.allDay,
  };
  if (event.end) {
    const durationMs = Math.max(0, event.end.ms - event.start.ms);
    if (event.start.allDay) {
      const end = new Date(start.getTime() + (durationMs || 86400000));
      const endDate = new Date(end.getTime() - 1000);
      out.endDateKey = keyOf(endDate);
    } else {
      const end = new Date(start.getTime() + durationMs);
      out.endDateKey = keyOf(end);
      out.endTime = timeOf(end);
    }
  }
  return out;
}

export interface ExpandOptions {
  /** First day to include, as a local date. Defaults to today. */
  from?: Date;
  /** How many days ahead to include. Defaults to 90. */
  days?: number;
  /** Hard cap on occurrences returned. Defaults to 400. */
  limit?: number;
}

/** Read an .ics file and return its occurrences between from and from + days. */
export function expandIcs(text: string, options: ExpandOptions = {}): IcsOccurrence[] {
  const from = new Date(options.from ?? new Date());
  from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + (options.days ?? 90) * 86400000);
  to.setHours(23, 59, 59, 999);
  const limit = options.limit ?? 400;
  const out: IcsOccurrence[] = [];

  for (const event of parseEvents(text)) {
    const base = dateAt(event.start.dateKey, event.start.time);
    const startKey = event.start.time ? `${event.start.dateKey}T${event.start.time}` : event.start.dateKey;
    if (event.exdates.has(startKey)) continue;

    // A one-off event keeps a stable key so a time or title change updates the
    // same task. Repeating events use the occurrence time as their key.
    if (!event.rrule) {
      if (base.getTime() >= from.getTime() && base.getTime() <= to.getTime()) {
        out.push(occurrenceFrom(base, event, 'once'));
      }
      continue;
    }

    const rule = parseRule(event.rrule);
    if (!rule.valid) {
      if (base.getTime() >= from.getTime() && base.getTime() <= to.getTime()) out.push(occurrenceFrom(base, event, 'once'));
      continue;
    }

    const baseDay = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    const baseWeekday = baseDay.getDay();
    let produced = 0;
    let day = new Date(baseDay);
    let guard = 0;
    const maxDays = Math.ceil((to.getTime() - baseDay.getTime()) / 86400000) + 2;
    const stepCap = Math.min(Math.max(maxDays, 0) + 1, 20000);

    while (guard < stepCap && day.getTime() <= to.getTime()) {
      guard += 1;
      const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), base.getHours(), base.getMinutes(), 0, 0);
      const dayDiff = Math.round((day.getTime() - baseDay.getTime()) / 86400000);
      let match = false;
      switch (rule.freq) {
        case 'DAILY':
          match = dayDiff % rule.interval === 0;
          break;
        case 'WEEKLY': {
          const weekDiff = Math.floor(dayDiff / 7);
          const weekday = day.getDay();
          if (weekDiff % rule.interval === 0) {
            match = rule.byDay.length > 0 ? rule.byDay.includes(weekday) : weekday === baseWeekday;
          }
          break;
        }
        case 'MONTHLY':
          match = day.getDate() === baseDay.getDate() && (day.getFullYear() - baseDay.getFullYear()) * 12 + (day.getMonth() - baseDay.getMonth()) >= 0 && ((day.getFullYear() - baseDay.getFullYear()) * 12 + (day.getMonth() - baseDay.getMonth())) % rule.interval === 0;
          break;
        case 'YEARLY':
          match =
            day.getMonth() === baseDay.getMonth() &&
            day.getDate() === baseDay.getDate() &&
            (day.getFullYear() - baseDay.getFullYear()) % rule.interval === 0;
          break;
      }
      if (match) {
        if (rule.count !== undefined && produced >= rule.count) break;
        if (rule.until !== undefined && candidate.getTime() > rule.until) break;
        produced += 1;
        const occKey = event.start.allDay ? keyOf(candidate) : `${keyOf(candidate)}T${timeOf(candidate)}`;
        if (!event.exdates.has(occKey) && candidate.getTime() >= from.getTime()) {
          out.push(occurrenceFrom(candidate, event, occKey));
          if (out.length >= limit) return out.sort((a, b) => (a.dateKey + (a.time ?? '')).localeCompare(b.dateKey + (b.time ?? '')));
        }
      }
      day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      if (rule.until !== undefined && day.getTime() > rule.until) break;
    }
  }

  return out.sort((a, b) => (a.dateKey + (a.time ?? '')).localeCompare(b.dateKey + (b.time ?? '')));
}

function shortHash(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function icsTaskId(feedId: string, uidValue: string, occurrenceKey: string): string {
  return `ics-${feedId}-${shortHash(`${uidValue}|${occurrenceKey}`)}`;
}

export interface FeedSyncResult {
  tasks: Task[];
  added: number;
  updated: number;
  removed: number;
}

/**
 * Merge feed occurrences into the task list. Events become tasks on the feed's
 * chosen list, keep a stable id, and update in place on later syncs. Completed
 * synced tasks stay as history. Removed or moved events drop uncompleted tasks.
 */
export function applyFeedOccurrences(
  tasks: Task[],
  feed: CalendarFeed,
  occurrences: IcsOccurrence[],
  now: Date = new Date(),
): FeedSyncResult {
  const next = [...tasks];
  const existing = tasks.filter((t) => t.ics?.feedId === feed.id);
  const byKey = new Map(existing.map((t) => [`${t.ics!.uid}|${t.ics!.occurrence}`, t]));
  const seen = new Set<string>();
  let added = 0;
  let updated = 0;
  let removed = 0;
  let maxOrder = tasks.reduce((max, t) => Math.max(max, t.order), 0);

  for (const occ of occurrences) {
    const key = `${occ.uid}|${occ.occurrenceKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const notes = [occ.description, occ.location ? `Location: ${occ.location}` : ''].filter(Boolean).join('\n\n');
    const prev = byKey.get(key);
    if (prev) {
      const index = next.findIndex((t) => t.id === prev.id);
      if (index < 0) continue;
      const patch: Partial<Task> = {
        title: occ.title,
        dueDate: occ.dateKey,
        dueTime: occ.time,
        endDate: occ.endDateKey ?? occ.dateKey,
        endTime: occ.endTime,
        notes: notes || prev.notes,
        listId: feed.listId,
      };
      const changed = (Object.keys(patch) as (keyof Task)[]).some((field) => prev[field] !== patch[field]);
      if (changed) {
        next[index] = { ...prev, ...patch };
        updated += 1;
      }
      continue;
    }
    maxOrder += 1;
    const task: Task = {
      id: icsTaskId(feed.id, occ.uid, occ.occurrenceKey),
      title: occ.title,
      notes,
      listId: feed.listId,
      completed: false,
      dueDate: occ.dateKey,
      dueTime: occ.time,
      startDate: occ.dateKey,
      endDate: occ.endDateKey ?? occ.dateKey,
      endTime: occ.endTime,
      priority: 'none',
      tags: [],
      subtasks: [],
      attachments: [],
      comments: [],
      assignees: [],
      reminders: [],
      repeat: 'none',
      constantReminder: false,
      location: null,
      createdAt: now.toISOString(),
      order: maxOrder,
      ics: { feedId: feed.id, uid: occ.uid, occurrence: occ.occurrenceKey },
    };
    next.push(task);
    added += 1;
  }

  // Remove uncompleted synced tasks that no longer match an occurrence in the window.
  const staleIds = new Set(
    existing
      .filter((t) => !t.completed && !seen.has(`${t.ics!.uid}|${t.ics!.occurrence}`))
      .map((t) => t.id),
  );
  const result = staleIds.size > 0 ? next.filter((t) => !staleIds.has(t.id)) : next;
  removed = staleIds.size;

  return { tasks: result, added, updated, removed };
}

/** Today's date key, used by the sync window. */
export function syncWindowStart(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Today's date key for tests and callers that need the window start label. */
export function todayKeyForSync(): string {
  return dateKey(syncWindowStart());
}
