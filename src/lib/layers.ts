import type { AppData } from '../types';
import { addDaysKey, dateKey, daysBetween, parseKey } from './date';
import { habitsOnDay, isGoal, isGoalLogged, isHabitDone } from './habits';
import { repeatOccurrenceOn } from './tasks';

export type DayItemKind = 'task' | 'focus' | 'event' | 'habit' | 'countdown';

export interface DayItem {
  id: string;
  kind: DayItemKind;
  title: string;
  color: string;
  timed: boolean;
  /** Minutes from midnight. */
  start: number;
  /** Minutes. Zero for all-day items. */
  duration: number;
  /** First day of a timed task that crosses midnight. */
  rangeStartDate?: string;
  /** Full task start and length in minutes, used for labels on each day piece. */
  fullStart?: number;
  fullDuration?: number;
  subtitle?: string;
  taskId?: string;
  /** For repeating tasks: the repeat date this item represents. */
  occurrenceDate?: string;
  /** 1-based occurrence index for repeating tasks. */
  occurrenceIndex?: number;
  /** True when this item is a repeat occurrence, not the original due date. */
  projected?: boolean;
  refId?: string;
  done?: boolean;
  sessionKind?: string;
  /** Chore tasks and focus time on chore tasks appear on timelines, but stay out of statistics. */
  chore?: boolean;
}

const toMin = (time?: string): number => {
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  return Math.min(24 * 60 - 1, Math.max(0, (h || 0) * 60 + (m || 0)));
};

const fmtClock = (minutes: number): string => {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
};

export const formatMinLabel = (min: number): string => {
  const safe = Math.max(0, Math.round(min));
  if (safe >= 60) return `${Math.floor(safe / 60)}h${safe % 60 ? ` ${safe % 60}m` : ''}`;
  return `${safe}m`;
};

export const clockLabel = fmtClock;

/** Everything that can appear on a time view for one day, filtered by the timeline layers in settings. */
export function buildDayItems(data: AppData, key: string, now = new Date()): DayItem[] {
  const layers = data.settings.timeline;
  const today = dateKey(now);
  const items: DayItem[] = [];

  if (layers.tasks) {
    data.tasks.forEach((task) => {
      if (!task.dueDate) return;
      // Tasks marked as won't do never show on the calendar timeline.
      if (task.wontDo) return;
      if (task.completed && data.settings.hideCompletedInTimeline) return;
      const list = data.lists.find((l) => l.id === task.listId);
      const color = list?.color ?? '#4f6ef7';
      const chore = !!list?.chore;
      const subtitle = task.notes.trim() ? task.notes.replace(/[#>*`_-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180) : undefined;
      const activeRepeat = task.repeat !== 'none' && !task.completed && !task.wontDo;

      if (activeRepeat) {
        const candidates: { occDate: string; index: number }[] = [];
        const todayOcc = repeatOccurrenceOn(task, key);
        if (todayOcc) candidates.push({ occDate: todayOcc.date, index: todayOcc.index });
        const prevOcc = task.dueTime ? repeatOccurrenceOn(task, addDaysKey(key, -1)) : null;
        if (prevOcc) {
          const start = toMin(task.dueTime);
          const duration = Math.max(5, Math.min(12 * 60, task.durationMin ?? 30));
          if (start + duration > 1440) candidates.push({ occDate: prevOcc.date, index: prevOcc.index });
        }
        const seen = new Set<string>();
        candidates.forEach(({ occDate, index }) => {
          const sig = `${occDate}-${index}`;
          if (seen.has(sig)) return;
          seen.add(sig);
          const offset = daysBetween(occDate, key);
          if (offset < 0) return;
          const projected = occDate !== task.dueDate;
          if (task.dueTime) {
            const start = toMin(task.dueTime);
            const duration = Math.max(5, Math.min(12 * 60, task.durationMin ?? 30));
            const dayStart = offset * 1440;
            const from = Math.max(start, dayStart);
            const to = Math.min(start + duration, dayStart + 1440);
            if (to <= from) return;
            items.push({
              id: offset === 0 ? `task-${task.id}-${occDate}` : `task-${task.id}-${occDate}-d${offset}`,
              kind: 'task',
              title: task.title,
              color,
              timed: true,
              start: from - dayStart,
              duration: to - from,
              rangeStartDate: occDate,
              fullStart: start,
              fullDuration: duration,
              subtitle,
              taskId: task.id,
              done: task.completed,
              chore,
              occurrenceDate: occDate,
              occurrenceIndex: index,
              projected,
            });
            return;
          }
          if (occDate !== key) return;
          items.push({
            id: `task-${task.id}-${occDate}`,
            kind: 'task',
            title: task.title,
            color,
            timed: false,
            start: 0,
            duration: 0,
            subtitle,
            taskId: task.id,
            done: task.completed,
            chore,
            occurrenceDate: occDate,
            occurrenceIndex: index,
            projected,
          });
        });
        return;
      }

      if (task.dueTime) {
        // Split a timed task that runs past midnight across the days it touches.
        const start = toMin(task.dueTime);
        const duration = Math.max(5, Math.min(12 * 60, task.durationMin ?? 30));
        const offset = daysBetween(task.dueDate, key);
        if (offset < 0) return;
        const dayStart = offset * 1440;
        const from = Math.max(start, dayStart);
        const to = Math.min(start + duration, dayStart + 1440);
        if (to <= from) return;
        items.push({
          id: offset === 0 ? `task-${task.id}` : `task-${task.id}-d${offset}`,
          kind: 'task',
          title: task.title,
          color,
          timed: true,
          start: from - dayStart,
          duration: to - from,
          rangeStartDate: task.dueDate,
          fullStart: start,
          fullDuration: duration,
          subtitle,
          taskId: task.id,
          done: task.completed,
          chore,
        });
        return;
      }
      if (task.dueDate !== key) return;
      items.push({
        id: `task-${task.id}`,
        kind: 'task',
        title: task.title,
        color,
        timed: false,
        start: 0,
        duration: 0,
        subtitle,
        taskId: task.id,
        done: task.completed,
        chore,
      });
    });
  }

  if (layers.focus) {
    const dayStart = parseKey(key).getTime();
    const dayEnd = dayStart + 86400_000;
    data.focusSessions.forEach((session) => {
      const endMs = new Date(session.endedAt).getTime();
      const startMs = session.startedAt ? new Date(session.startedAt).getTime() : endMs - session.minutes * 60_000;
      const segs = session.segments && session.segments.length > 0
        ? session.segments.map((s) => ({ start: new Date(s.start).getTime(), end: new Date(s.end).getTime() }))
        : [{ start: startMs, end: endMs }];
      const task = session.taskId ? data.tasks.find((t) => t.id === session.taskId) : undefined;
      const chore = !!task && !!data.lists.find((l) => l.id === task.listId)?.chore;
      const isFlow = session.kind === 'stopwatch';
      segs.forEach((seg, i) => {
        const from = Math.max(seg.start, dayStart);
        const to = Math.min(seg.end, dayEnd);
        if (to - from < 30_000) return;
        const start = (from - dayStart) / 60_000;
        const duration = Math.max(1, (to - from) / 60_000);
        items.push({
          id: `focus-${session.id}-${i}`,
          kind: 'focus',
          title: task ? task.title : isFlow ? 'Flow session' : 'Focus session',
          color: isFlow ? '#0ea5b7' : '#7c5cff',
          timed: true,
          start,
          duration,
          subtitle: `${chore ? 'Chore · ' : ''}${isFlow ? 'Stopwatch' : 'Pomodoro'} · ${fmtClock(start)} – ${fmtClock(start + duration)}`,
          taskId: session.taskId,
          sessionKind: session.kind ?? 'pomodoro',
          chore,
        });
      });
    });
  }

  if (layers.events) {
    data.countdowns.forEach((event) => {
      if (event.date !== key || !event.time) return;
      const start = toMin(event.time);
      items.push({
        id: `event-${event.id}`,
        kind: 'event',
        title: event.title,
        color: event.color,
        timed: true,
        start,
        duration: 60,
        subtitle: `Event · ${fmtClock(start)}`,
        refId: event.id,
      });
    });
  }

  if (layers.countdowns) {
    data.countdowns.forEach((event) => {
      if (event.date !== key) return;
      if (event.time && layers.events) return;
      items.push({
        id: `countdown-${event.id}`,
        kind: 'countdown',
        title: event.title,
        color: event.color,
        timed: false,
        start: 0,
        duration: 0,
        subtitle: event.time ? `Countdown · ${fmtClock(toMin(event.time))}` : 'Countdown today',
        refId: event.id,
      });
    });
  }

  if (layers.habits) {
    const dayHabits = habitsOnDay(data.habits, key);
    dayHabits.forEach((habit) => {
      const future = key > today;
      const done = future ? false : isHabitDone(habit, key);
      if (isGoal(habit) && (future || !isGoalLogged(habit, key))) return;
      items.push({
        id: `habit-${habit.id}-${key}`,
        kind: 'habit',
        title: habit.name,
        color: habit.color,
        timed: false,
        start: 0,
        duration: 0,
        subtitle: future ? 'Planned habit' : done ? 'Habit done' : 'Habit not done',
        refId: habit.id,
        done,
      });
    });
  }

  return items;
}
