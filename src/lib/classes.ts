import type { ClassInfo, ClassMark, ClassRecord } from '../types';
import { addDaysKey, parseKey } from './date';

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const CLASS_COLORS = ['#4f6ef7', '#0e9f76', '#d98a12', '#8b5cf6', '#ef7a6b', '#0ea5b7', '#db4b8a', '#64748b'];
export const CLASS_MARK_LABEL: Record<ClassMark, string> = { present: 'Attended', absent: 'Missed', cancelled: 'Cancelled' };

export interface ClassSession {
  key: string;
  classId: string;
  date: string;
  kind: 'regular' | 'extra';
  record?: ClassRecord;
}

export const sessionKey = (classId: string, date: string): string => `${classId}|${date}`;

export const isRegularDay = (cls: ClassInfo, key: string): boolean =>
  key >= cls.startDate && cls.days.includes(parseKey(key).getDay());

/** Regular and extra sessions of one class in [from, to], sorted by date. */
export function classSessions(cls: ClassInfo, records: ClassRecord[], from: string, to: string): ClassSession[] {
  const own = records.filter((r) => r.classId === cls.id);
  const recordByDate = new Map<string, ClassRecord>();
  const extraByDate = new Map<string, ClassRecord>();
  own.forEach((r) => {
    if (r.kind === 'regular') recordByDate.set(r.date, r);
    else extraByDate.set(r.date, r);
  });
  const out: ClassSession[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 5000) {
    if (isRegularDay(cls, cursor)) {
      // An extra record on a regular day (for example after a reschedule) still counts.
      const record = recordByDate.get(cursor) ?? extraByDate.get(cursor);
      out.push({ key: sessionKey(cls.id, cursor), classId: cls.id, date: cursor, kind: 'regular', record });
    }
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  own.forEach((r) => {
    if (r.kind !== 'extra') return;
    if (r.date < from || r.date > to) return;
    if (out.some((s) => s.date === r.date)) return;
    out.push({ key: sessionKey(cls.id, r.date), classId: cls.id, date: r.date, kind: 'extra', record: r });
  });
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

/** Sessions for one specific date. */
export function classSessionsOn(cls: ClassInfo, records: ClassRecord[], date: string): ClassSession[] {
  return classSessions(cls, records, date, date);
}

export interface ClassStats {
  occurred: number;
  attended: number;
  missed: number;
  cancelled: number;
  unmarked: number;
  percent: number | null;
  critical: boolean;
}

/** Attendance from the class start date through today. Cancelled sessions are not counted. */
export function classStats(cls: ClassInfo, records: ClassRecord[], today: string): ClassStats {
  const sessions = classSessions(cls, records, cls.startDate, today);
  let attended = 0;
  let missed = 0;
  let cancelled = 0;
  let unmarked = 0;
  sessions.forEach((s) => {
    const status = s.record?.status;
    if (status === 'present') attended += 1;
    else if (status === 'absent') missed += 1;
    else if (status === 'cancelled') cancelled += 1;
    else unmarked += 1;
  });
  const occurred = attended + missed;
  const percent = occurred === 0 ? null : Math.round((attended / occurred) * 100);
  const critical = percent !== null && percent < cls.critical;
  return { occurred, attended, missed, cancelled, unmarked, percent, critical };
}

export interface CourseScore {
  weighted: number;
  totalWeight: number;
  percent: number | null;
}

/** Weighted course score: sum((gained / total) * weight) / sum(weight), as a percent. */
export function courseScore(cls: ClassInfo): CourseScore {
  const marks = cls.marks ?? [];
  let weighted = 0;
  let totalWeight = 0;
  marks.forEach((m) => {
    const w = Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 0;
    if (w <= 0 || !(m.total > 0)) return;
    totalWeight += w;
    weighted += (Math.max(0, m.gained) / m.total) * w;
  });
  return {
    weighted,
    totalWeight,
    percent: totalWeight > 0 ? Math.round((weighted / totalWeight) * 1000) / 10 : null,
  };
}

export const scheduleLabel = (days: number[]): string => {
  if (days.length === 0) return 'No fixed days';
  if (days.length === 7) return 'Every day';
  return DAY_ORDER.filter((d) => days.includes(d)).map((d) => DAY_NAMES[d]).join(', ');
};
