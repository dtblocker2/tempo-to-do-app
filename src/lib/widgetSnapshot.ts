import type { AppData, Habit, Task, WidgetDye, WidgetTheme } from '../types';
import { dateKey } from './date';
import { goalProgress, goalTarget, habitCountTarget, habitDurationTarget, habitKind, habitRawValue, habitsOnDay, isGoal, isHabitDone } from './habits';
import { buildDayItems, clockLabel } from './layers';
import { DEFAULT_WIDGET_DYE, DEFAULT_WIDGET_THEME } from './widgets';

export interface WidgetTask {
  id: string;
  title: string;
  time: string;
  done: boolean;
  color: string;
}

export interface WidgetHabit {
  id: string;
  name: string;
  detail: string;
  done: boolean;
  color: string;
}

export interface WidgetCountdown {
  id: string;
  title: string;
  date: string;
  time?: string;
  color: string;
  note?: string;
  repeat?: string;
  pinned?: boolean;
  icon?: string;
}

export interface WidgetTimelineItem {
  id: string;
  title: string;
  time: string;
  color: string;
  kind: string;
  done: boolean;
}

export interface WidgetMoney {
  balance: number;
  freeBalance: number;
}

export interface WidgetGoal {
  id: string;
  name: string;
  progress: number;
  target: number;
  color: string;
  period: string;
}

export interface WidgetHeatDay {
  date: string;
  count: number;
  total: number;
}

export interface WidgetSnapshot {
  date: string;
  updatedAt: number;
  widgetTheme: WidgetTheme;
  widgetDye: WidgetDye;
  tasks: WidgetTask[];
  taskCount: number;
  habits: WidgetHabit[];
  habitDone: number;
  habitTotal: number;
  countdowns: WidgetCountdown[];
  timeline: WidgetTimelineItem[];
  /** The next day and its items, so the timeline widget can roll over at midnight without the app open. */
  timelineNextDate: string;
  timelineNext: WidgetTimelineItem[];
  money?: WidgetMoney;
  goals?: WidgetGoal[];
  allTasks?: WidgetTask[];
  heatDays?: WidgetHeatDay[];
}

export interface WidgetAction {
  type: string;
  taskId?: string;
  done?: boolean;
  habitId?: string;
  date?: string;
}

function formatTime12(time?: string): string {
  if (!time) return '';
  const [hRaw, mRaw] = time.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h)) return '';
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(Number.isFinite(m) ? m : 0).padStart(2, '0')} ${suffix}`;
}

function habitDetail(habit: Habit, today: string): { detail: string; done: boolean } {
  if (isGoal(habit)) {
    const p = goalProgress(habit, today);
    return { detail: `${p.done}/${goalTarget(habit)}`, done: p.done >= p.target };
  }
  const kind = habitKind(habit);
  const done = isHabitDone(habit, today);
  if (kind === 'count') {
    const value = habitRawValue(habit, today);
    const target = habitCountTarget(habit);
    return { detail: habit.unit ? `${value}/${target}${habit.unit}` : `${value}/${target}`, done };
  }
  if (kind === 'duration') {
    const value = habitRawValue(habit, today);
    const target = habitDurationTarget(habit);
    return { detail: habit.unit ? `${value}/${target}${habit.unit}` : `${value}/${target}m`, done };
  }
  return { detail: done ? 'Done' : '', done };
}

export function buildWidgetSnapshot(data: AppData, now = new Date()): WidgetSnapshot {
  const today = dateKey(now);
  const listColor = new Map(data.lists.map((l) => [l.id, l.color || '#4f6ef7']));

  const dueTasks: Task[] = data.tasks
    .filter((t) => !t.completed && !t.wontDo && t.dueDate && t.dueDate <= today)
    .sort((a, b) => {
      const aOver = a.dueDate! < today ? 0 : 1;
      const bOver = b.dueDate! < today ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      if (a.dueDate! !== b.dueDate!) return a.dueDate! < b.dueDate! ? -1 : 1;
      const at = a.dueTime ?? '99:99';
      const bt = b.dueTime ?? '99:99';
      if (at !== bt) return at < bt ? -1 : 1;
      const rank = { high: 0, medium: 1, low: 2, none: 3 };
      return rank[a.priority] - rank[b.priority];
    });

  const tasks: WidgetTask[] = dueTasks.slice(0, 20).map((t) => {
    const time = formatTime12(t.dueTime);
    const overdue = !!t.dueDate && t.dueDate < today;
    return {
      id: t.id,
      title: t.title,
      time: overdue ? (time ? `Overdue · ${time}` : 'Overdue') : time,
      done: false,
      color: listColor.get(t.listId) ?? '#4f6ef7',
    };
  });

  const todayHabits = habitsOnDay(data.habits, today).map((h) => {
    const { detail, done } = habitDetail(h, today);
    return { id: h.id, name: h.name, detail, done, color: h.color || '#4f6ef7' };
  });

  // Every countdown is sent to the widget. Each countdown widget instance picks
  // the one it follows by id, so it is not limited to the nearest moment.
  const countdowns: WidgetCountdown[] = [...data.countdowns]
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
    .map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date,
      time: e.time,
      color: e.color || '#4f6ef7',
      note: e.note,
      repeat: e.repeat ?? 'none',
      pinned: !!e.pinned,
      icon: e.icon,
    }));

  // Timeline items for the timeline widget. Timed items come first in clock
  // order; all-day items follow. Every item is kept so the widget can show as
  // many rows as its height allows and count the rest.
  const buildTimeline = (key: string): WidgetTimelineItem[] =>
    buildDayItems(data, key, now)
      .slice()
      .sort((a, b) => (a.timed === b.timed ? a.start - b.start : a.timed ? -1 : 1))
      .map((item) => ({
        id: item.id,
        title: item.title,
        time: item.timed ? clockLabel(item.start) : 'All day',
        color: item.color || '#4f6ef7',
        kind: item.kind,
        done: !!item.done,
      }));

  const timeline = buildTimeline(today);
  const timelineNextDate = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const timelineNext = buildTimeline(timelineNextDate);

  // Money snapshot.
  const balance = data.transactions.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);
  const wishSaved = data.wishlist.reduce((sum, w) => sum + w.saved, 0);
  const money: WidgetMoney = { balance, freeBalance: balance - wishSaved };

  // Goals snapshot (weekly/monthly/yearly habits).
  const goals: WidgetGoal[] = data.habits
    .filter((h) => isGoal(h))
    .map((h) => {
      const p = goalProgress(h, today);
      return { id: h.id, name: h.name, progress: p.done, target: p.target, color: h.color || '#4f6ef7', period: h.period || 'weekly' };
    })
    .slice(0, 8);

  // All pending tasks snapshot.
  const allTasks: WidgetTask[] = data.tasks
    .filter((t) => !t.completed && !t.wontDo)
    .sort((a, b) => {
      const ad = a.dueDate || '9999-12-31';
      const bd = b.dueDate || '9999-12-31';
      if (ad !== bd) return ad < bd ? -1 : 1;
      const at = a.dueTime || '99:99';
      const bt = b.dueTime || '99:99';
      return at.localeCompare(bt);
    })
    .slice(0, 8)
    .map((t) => ({
      id: t.id,
      title: t.title,
      time: t.dueDate ? (t.dueTime ? formatTime12(t.dueTime) : (t.dueDate < today ? 'Overdue' : 'No time')) : 'No date',
      done: false,
      color: listColor.get(t.listId) ?? '#4f6ef7',
    }));

  // 7-day heatmap (habit completion counts).
  const heatDays: WidgetHeatDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    const key = dateKey(d);
    const scheduled = habitsOnDay(data.habits, key);
    const doneCount = scheduled.filter((h) => isHabitDone(h, key)).length;
    return { date: key, count: doneCount, total: scheduled.length };
  });

  return {
    date: today,
    updatedAt: now.getTime(),
    widgetTheme: data.settings.widgetTheme ?? DEFAULT_WIDGET_THEME,
    widgetDye: data.settings.widgetDye ?? DEFAULT_WIDGET_DYE,
    tasks,
    taskCount: dueTasks.length,
    habits: todayHabits.slice(0, 12),
    habitDone: todayHabits.filter((h) => h.done).length,
    habitTotal: todayHabits.length,
    countdowns,
    timeline,
    timelineNextDate,
    timelineNext,
    money,
    goals,
    allTasks,
    heatDays,
  };
}
