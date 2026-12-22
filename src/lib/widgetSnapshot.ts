import type { AppData, Habit, Task, WidgetDensity, WidgetDye, WidgetTheme, WidgetTone } from '../types';
import { dateKey, parseKey } from './date';
import { goalProgress, goalTarget, habitCountTarget, habitDurationTarget, habitKind, habitRawValue, habitsOnDay, isGoal, isHabitDone } from './habits';
import { buildDayItems, clockLabel } from './layers';
import { taskMatchesFilter } from './tasks';
import {
  clampWidgetNumber,
  DEFAULT_WIDGET_ACCENT_BAR,
  DEFAULT_WIDGET_DENSITY,
  DEFAULT_WIDGET_DETAILS,
  DEFAULT_WIDGET_DYE,
  DEFAULT_WIDGET_FONT_SCALE,
  DEFAULT_WIDGET_OPACITY,
  DEFAULT_WIDGET_QUICK_ACTIONS,
  DEFAULT_WIDGET_THEME,
  DEFAULT_WIDGET_TONE,
  widgetThemeFontScale,
  widgetThemeRadius,
} from './widgets';

export interface WidgetTask {
  id: string;
  title: string;
  time: string;
  done: boolean;
  color: string;
  /** Used by each Task list widget's own list or filter setting. */
  listId?: string;
  dueDate?: string;
  /** Raw due time as HH:MM, so the widget can relabel rows after midnight. */
  dueTime?: string;
  priority?: string;
}

export interface WidgetList {
  id: string;
  name: string;
  color: string;
}

export interface WidgetTaskFilter {
  id: string;
  name: string;
  /** Ordered task ids that match this custom filter right now. */
  taskIds: string[];
  /** Ordered ids that match the filter rules if the task is pending. */
  pendingIds: string[];
  /** Ordered ids that match the filter rules if the task is completed. */
  completedIds: string[];
  /** The same three lists for the next day, so smart filters roll over at midnight. */
  nextTaskIds: string[];
  nextPendingIds: string[];
  nextCompletedIds: string[];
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

/** Date-based widget data for the day after the snapshot date, so widgets stay right at midnight. */
export interface WidgetNextDay {
  date: string;
  tasks: WidgetTask[];
  taskCount: number;
  habits: WidgetHabit[];
  habitDone: number;
  habitTotal: number;
  heatDays: WidgetHeatDay[];
  heatMonth: WidgetHeatDay[];
  goals: WidgetGoal[];
}

export interface WidgetSnapshot {
  date: string;
  updatedAt: number;
  widgetTheme: WidgetTheme;
  widgetDye: WidgetDye;
  widgetTone: WidgetTone;
  widgetOpacity: number;
  widgetRadius: number;
  widgetFontScale: number;
  widgetDensity: WidgetDensity;
  widgetAccentBar: boolean;
  widgetDetails: boolean;
  widgetQuickActions: boolean;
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
  completedTasks?: WidgetTask[];
  taskLists?: WidgetList[];
  taskFilters?: WidgetTaskFilter[];
  heatDays?: WidgetHeatDay[];
  /** 30 days of heatmap data for the heatmap widget's 30-day option. */
  heatMonth?: WidgetHeatDay[];
  /** Other widgets read their date-based data from here when the date has moved on by one day. */
  nextDay?: WidgetNextDay;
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
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrow = dateKey(tomorrowDate);
  const listColor = new Map(data.lists.map((l) => [l.id, l.color || '#4f6ef7']));

  const dueTasksFor = (day: string): Task[] =>
    data.tasks
      .filter((t) => !t.completed && !t.wontDo && t.dueDate && t.dueDate <= day)
      .sort((a, b) => {
        const aOver = a.dueDate! < day ? 0 : 1;
        const bOver = b.dueDate! < day ? 0 : 1;
        if (aOver !== bOver) return aOver - bOver;
        if (a.dueDate! !== b.dueDate!) return a.dueDate! < b.dueDate! ? -1 : 1;
        const at = a.dueTime ?? '99:99';
        const bt = b.dueTime ?? '99:99';
        if (at !== bt) return at < bt ? -1 : 1;
        const rank = { high: 0, medium: 1, low: 2, none: 3 };
        return rank[a.priority] - rank[b.priority];
      });

  // Today widget rows. Each row carries its raw due time so the widget can relabel it after midnight.
  const tasksFor = (day: string): { tasks: WidgetTask[]; taskCount: number } => {
    const due = dueTasksFor(day);
    const rows: WidgetTask[] = due.slice(0, 20).map((t) => {
      const time = formatTime12(t.dueTime);
      const overdue = !!t.dueDate && t.dueDate < day;
      return {
        id: t.id,
        title: t.title,
        time: overdue ? (time ? `Overdue · ${time}` : 'Overdue') : time,
        done: false,
        color: listColor.get(t.listId) ?? '#4f6ef7',
        listId: t.listId,
        dueDate: t.dueDate || '',
        dueTime: t.dueTime || '',
        priority: t.priority,
      };
    });
    return { tasks: rows, taskCount: due.length };
  };

  const habitsFor = (day: string): WidgetHabit[] =>
    habitsOnDay(data.habits, day).map((h) => {
      const { detail, done } = habitDetail(h, day);
      return { id: h.id, name: h.name, detail, done, color: h.color || '#4f6ef7' };
    });

  const goalsFor = (day: string): WidgetGoal[] =>
    data.habits
      .filter((h) => isGoal(h))
      .map((h) => {
        const p = goalProgress(h, day);
        return { id: h.id, name: h.name, progress: p.done, target: p.target, color: h.color || '#4f6ef7', period: h.period || 'weekly' };
      })
      .slice(0, 8);

  const heatFor = (day: string, count: number): WidgetHeatDay[] => {
    const base = parseKey(day);
    return Array.from({ length: count }, (_, i) => {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - (count - 1 - i));
      const key = dateKey(d);
      const scheduled = habitsOnDay(data.habits, key);
      const doneCount = scheduled.filter((h) => isHabitDone(h, key)).length;
      return { date: key, count: doneCount, total: scheduled.length };
    });
  };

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
  const buildTimeline = (day: string): WidgetTimelineItem[] =>
    buildDayItems(data, day, now)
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
  const timelineNext = buildTimeline(tomorrow);

  // Money snapshot.
  const balance = data.transactions.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);
  const wishSaved = data.wishlist.reduce((sum, w) => sum + w.saved, 0);
  const money: WidgetMoney = { balance, freeBalance: balance - wishSaved };

  // All pending tasks snapshot. Each Task list widget filters this list by its own setting.
  const pendingSorted: Task[] = data.tasks
    .filter((t) => !t.completed && !t.wontDo)
    .sort((a, b) => {
      const ad = a.dueDate || '9999-12-31';
      const bd = b.dueDate || '9999-12-31';
      if (ad !== bd) return ad < bd ? -1 : 1;
      const at = a.dueTime || '99:99';
      const bt = b.dueTime || '99:99';
      return at.localeCompare(bt);
    });
  const completedSorted: Task[] = data.tasks
    .filter((t) => t.completed && !t.wontDo)
    .sort((a, b) => (b.completedAt || b.createdAt).localeCompare(a.completedAt || a.createdAt));
  const pendingList = pendingSorted.slice(0, 200);
  const completedList = completedSorted.slice(0, 100);
  const completedSet = new Set(completedList.map((t) => t.id));

  const toWidgetTask = (t: Task, done: boolean): WidgetTask => ({
    id: t.id,
    title: t.title,
    time: done
      ? 'Done'
      : t.dueDate
        ? (t.dueTime ? formatTime12(t.dueTime) : (t.dueDate < today ? 'Overdue' : 'No time'))
        : 'No date',
    done,
    color: listColor.get(t.listId) ?? '#4f6ef7',
    listId: t.listId,
    dueDate: t.dueDate || '',
    dueTime: t.dueTime || '',
    priority: t.priority,
  });

  const allTasks: WidgetTask[] = pendingList.map((t) => toWidgetTask(t, false));
  const completedTasks: WidgetTask[] = completedList.map((t) => toWidgetTask(t, true));
  const taskLists: WidgetList[] = data.lists.map((l) => ({ id: l.id, name: l.name, color: l.color || '#4f6ef7' }));

  // Smart filter membership for both today and tomorrow. Java uses these lists to keep
  // smart filters in step when a task is ticked on a widget, and to roll over at midnight.
  const filterDefsFor = (day: string) =>
    data.filters.map((filter) => {
      const pendingIds: string[] = [];
      const completedIds: string[] = [];
      for (const t of pendingList) {
        if (taskMatchesFilter({ ...t, completed: false, wontDo: false }, filter, day)) pendingIds.push(t.id);
        if (taskMatchesFilter({ ...t, completed: true, wontDo: false }, filter, day)) completedIds.push(t.id);
      }
      for (const t of completedList) {
        if (taskMatchesFilter({ ...t, completed: false, wontDo: false }, filter, day)) pendingIds.push(t.id);
        if (taskMatchesFilter({ ...t, completed: true, wontDo: false }, filter, day)) completedIds.push(t.id);
      }
      return { pendingIds, completedIds };
    });
  const idsForState = (pendingIds: string[], completedIds: string[]) => [
    ...pendingIds.filter((id) => !completedSet.has(id)),
    ...completedIds.filter((id) => completedSet.has(id)),
  ];
  const filterToday = filterDefsFor(today);
  const filterTomorrow = filterDefsFor(tomorrow);
  const taskFilters: WidgetTaskFilter[] = data.filters.map((f, i) => {
    const cur = filterToday[i];
    const next = filterTomorrow[i];
    return {
      id: f.id,
      name: f.name,
      taskIds: idsForState(cur.pendingIds, cur.completedIds),
      pendingIds: cur.pendingIds,
      completedIds: cur.completedIds,
      nextTaskIds: idsForState(next.pendingIds, next.completedIds),
      nextPendingIds: next.pendingIds,
      nextCompletedIds: next.completedIds,
    };
  });

  const todayData = {
    tasks: tasksFor(today),
    habits: habitsFor(today),
    goals: goalsFor(today),
    heatDays: heatFor(today, 7),
    heatMonth: heatFor(today, 30),
  };
  const todayHabits = todayData.habits;
  const todayTasks = todayData.tasks;
  const tomorrowData = {
    tasks: tasksFor(tomorrow),
    habits: habitsFor(tomorrow),
    goals: goalsFor(tomorrow),
    heatDays: heatFor(tomorrow, 7),
    heatMonth: heatFor(tomorrow, 30),
  };
  const nextDay: WidgetNextDay = {
    date: tomorrow,
    tasks: tomorrowData.tasks.tasks,
    taskCount: tomorrowData.tasks.taskCount,
    habits: tomorrowData.habits,
    habitDone: tomorrowData.habits.filter((h) => h.done).length,
    habitTotal: tomorrowData.habits.length,
    heatDays: tomorrowData.heatDays,
    heatMonth: tomorrowData.heatMonth,
    goals: tomorrowData.goals,
  };

  const widgetTheme = data.settings.widgetTheme ?? DEFAULT_WIDGET_THEME;
  const widgetDye = data.settings.widgetDye ?? DEFAULT_WIDGET_DYE;
  const widgetTone = data.settings.widgetTone ?? DEFAULT_WIDGET_TONE;
  const widgetDensity = data.settings.widgetDensity ?? DEFAULT_WIDGET_DENSITY;

  return {
    date: today,
    updatedAt: now.getTime(),
    widgetTheme,
    widgetDye,
    widgetTone,
    widgetOpacity: clampWidgetNumber(data.settings.widgetOpacity, DEFAULT_WIDGET_OPACITY, 0, 100),
    widgetRadius: clampWidgetNumber(data.settings.widgetRadius, widgetThemeRadius(widgetTheme), 0, 32),
    widgetFontScale: clampWidgetNumber(data.settings.widgetFontScale, widgetThemeFontScale(widgetTheme) || DEFAULT_WIDGET_FONT_SCALE, 0.75, 1.4),
    widgetDensity: widgetDensity === 'compact' || widgetDensity === 'roomy' ? widgetDensity : 'comfortable',
    widgetAccentBar: data.settings.widgetAccentBar ?? DEFAULT_WIDGET_ACCENT_BAR,
    widgetDetails: data.settings.widgetDetails ?? DEFAULT_WIDGET_DETAILS,
    widgetQuickActions: data.settings.widgetQuickActions ?? DEFAULT_WIDGET_QUICK_ACTIONS,
    tasks: todayTasks.tasks,
    taskCount: todayTasks.taskCount,
    habits: todayHabits.slice(0, 12),
    habitDone: todayData.habits.filter((h) => h.done).length,
    habitTotal: todayData.habits.length,
    countdowns,
    timeline,
    timelineNextDate: tomorrow,
    timelineNext,
    money,
    goals: todayData.goals,
    allTasks,
    completedTasks,
    taskLists,
    taskFilters,
    heatDays: todayData.heatDays,
    heatMonth: todayData.heatMonth,
    nextDay,
  };
}
