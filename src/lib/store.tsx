import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import type {
  AppData,
  Attachment,
  CalendarFeed,
  ClassInfo,
  ClassMark,
  ClassRecord,
  CourseMark,
  Profile,
  Collaborator,
  CountdownEvent,
  CustomFilter,
  DiaryEntry,
  DiaryFontFile,
  FocusKind,
  FocusSegment,
  FocusSession,
  Habit,
  TaskHistoryEntry,
  KanbanBoard,
  KanbanColumn,
  LoanItem,
  Settings,
  Task,
  TaskList,
  Transaction,
  WishItem,
} from '../types';
import { addDaysKey, dateKey, daysBetween, parseKey, prettyDay } from './date';
import { habitCountTarget, habitDurationTarget, habitKind, habitRawValue, isGoal } from './habits';
import { applyFeedOccurrences, expandIcs } from './ics';
import { feedNameFromUrl, fetchIcsText, normalizeIcsUrl } from './calendarSync';
import { APP_VERSION, createSeedData, defaultSettings } from './seed';
import { maybeAutoBackup } from './backup';
import { newSubtask, nextRepeatDateKey, repeatEveryValue, uid } from './tasks';

function mergeSettings(saved?: Partial<Settings> | null): Settings {
  return {
    ...defaultSettings,
    ...(saved ?? {}),
    timeline: { ...defaultSettings.timeline, ...(saved?.timeline ?? {}) },
    hideCompletedInTimeline: saved?.hideCompletedInTimeline ?? defaultSettings.hideCompletedInTimeline,
  };
}

const STORAGE_KEY = 'tempo.data.v3';
const FIRED_KEY = 'tempo.reminders.fired';

function initialsOf(name: string, fallback = 'TM'): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || fallback;
}

/** Keep the current user's collaborator entry (avatars, assignees, comments) in step with the account profile. */
function syncMeCollaborator(data: AppData, profile?: Profile | null): AppData {
  if (!profile) return data;
  const name = (profile.name ?? '').trim();
  const email = (profile.email ?? '').trim();
  const avatar = profile.avatar;
  if (!name && !email && !avatar) return data;
  const me = data.collaborators.find((c) => c.id === data.currentUserId);
  if (!me) return data;
  const nextName = name || me.name;
  const nextEmail = email || me.email;
  const nextAvatar = avatar || undefined;
  if (me.name === nextName && me.email === nextEmail && me.avatar === nextAvatar && me.initials === initialsOf(nextName, me.initials)) return data;
  return {
    ...data,
    collaborators: data.collaborators.map((c) =>
      c.id !== data.currentUserId
        ? c
        : { ...c, name: nextName, email: nextEmail, initials: initialsOf(nextName, c.initials), avatar: nextAvatar },
    ),
  };
}

interface ToastState {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'warning';
  undo?: () => void;
}

export interface FeedSyncSummary {
  ok: boolean;
  /** Number of feeds that synced without error. */
  reached?: number;
  failed?: number;
  count?: number;
  added?: number;
  updated?: number;
  message?: string;
}

interface StoreValue {
  data: AppData;
  addTask: (input: Partial<Task> & { title: string }, silent?: boolean) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTask: (id: string) => void;
  /** Move a repeating task to its next date without completing it. */
  skipRepeatOccurrence: (id: string) => void;
  markTaskWontDo: (id: string) => void;
  clearCompletedTasks: () => void;
  clearWontDoTasks: () => void;
  deleteTask: (id: string) => void;
  deleteTasks: (ids: string[]) => void;
  completeTasks: (ids: string[]) => void;
  markTasksWontDo: (ids: string[]) => void;
  duplicateTask: (id: string) => void;
  addList: (input: Pick<TaskList, 'name' | 'color' | 'icon' | 'background'> & Partial<TaskList>) => TaskList;
  updateList: (id: string, patch: Partial<TaskList>) => void;
  deleteList: (id: string) => void;
  addFilter: (input: Omit<CustomFilter, 'id'>) => CustomFilter;
  updateFilter: (id: string, patch: Partial<CustomFilter>) => void;
  deleteFilter: (id: string) => void;
  addHabit: (input: Pick<Habit, 'name' | 'icon' | 'color' | 'target' | 'schedule'> & Partial<Habit>) => Habit;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  toggleHabit: (id: string, key: string) => void;
  setHabitValue: (id: string, key: string, value: boolean | number | null) => void;
  addHabitProgress: (id: string, key: string, delta: number) => void;
  addCountdown: (input: Omit<CountdownEvent, 'id'>) => CountdownEvent;
  updateCountdown: (id: string, patch: Partial<CountdownEvent>) => void;
  deleteCountdown: (id: string) => void;
  addCalendarFeed: (input: { name?: string; url: string; listId: string }) => CalendarFeed;
  updateCalendarFeed: (id: string, patch: Partial<CalendarFeed>) => void;
  deleteCalendarFeed: (id: string) => void;
  syncCalendarFeed: (id: string) => Promise<FeedSyncSummary>;
  syncAllCalendarFeeds: () => Promise<FeedSyncSummary>;
  addBoard: (name: string) => KanbanBoard;
  updateBoard: (id: string, patch: Partial<Pick<KanbanBoard, 'name' | 'description'>>) => void;
  deleteBoard: (id: string) => void;
  addBoardColumn: (boardId: string, title: string) => KanbanColumn | null;
  updateBoardColumn: (boardId: string, columnId: string, patch: Partial<Pick<KanbanColumn, 'title' | 'color'>>) => void;
  deleteBoardColumn: (boardId: string, columnId: string) => void;
  addTransaction: (input: Omit<Transaction, 'id' | 'createdAt'>) => Transaction;
  deleteTransaction: (id: string) => void;
  addWish: (input: Pick<WishItem, 'name' | 'target'> & Partial<WishItem>) => WishItem;
  updateWish: (id: string, patch: Partial<WishItem>) => void;
  deleteWish: (id: string) => void;
  allocateToWish: (id: string, delta: number) => void;
  addFocusSession: (input: { minutes: number; taskId?: string; kind?: FocusKind; startedAt?: string; endedAt?: string; segments?: FocusSegment[] }) => FocusSession;
  deleteFocusSession: (id: string) => void;
  addClass: (input: Omit<ClassInfo, 'id' | 'createdAt'>) => ClassInfo;
  updateClass: (id: string, patch: Partial<ClassInfo>) => void;
  deleteClass: (id: string) => void;
  addCourseMark: (classId: string, input: Omit<CourseMark, 'id'>) => CourseMark | null;
  updateCourseMark: (classId: string, markId: string, patch: Partial<CourseMark>) => void;
  deleteCourseMark: (classId: string, markId: string) => void;
  markClass: (classId: string, date: string, status: ClassMark | undefined, kind?: 'regular' | 'extra', patch?: Partial<ClassRecord>) => void;
  clearClassMark: (classId: string, date: string) => void;
  addExtraClass: (classId: string, date: string) => boolean;
  rescheduleClass: (classId: string, from: string, to: string) => boolean;
  addLoan: (input: Pick<LoanItem, 'direction' | 'item' | 'person'> & Partial<LoanItem>) => LoanItem;
  updateLoan: (id: string, patch: Partial<LoanItem>) => void;
  deleteLoan: (id: string) => void;
  addDiary: (input: Partial<DiaryEntry> & { date: string }) => DiaryEntry;
  updateDiary: (id: string, patch: Partial<DiaryEntry>) => void;
  deleteDiary: (id: string) => void;
  deleteDiaries: (ids: string[]) => void;
  addDiaryFont: (input: Pick<DiaryFontFile, 'name' | 'family' | 'dataUrl' | 'format'>) => DiaryFontFile;
  deleteDiaryFont: (id: string) => void;
  addDiaryFile: (input: Pick<Attachment, 'name' | 'type' | 'dataUrl' | 'thumb'>) => Attachment;
  deleteDiaryFile: (id: string) => void;
  addCollaborator: (input: Pick<Collaborator, 'name' | 'email'>) => Collaborator;
  updateSettings: (patch: Partial<Settings>) => void;
  updateBudgets: (patch: Record<string, number>) => void;
  updateProfile: (patch: Partial<Profile>) => void;
  importData: (raw: unknown) => boolean;
  resetData: () => void;
  clearData: () => void;
  notify: (message: string, tone?: ToastState['tone'], undo?: () => void) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

function loadData(): AppData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as AppData;
      if (parsed && parsed.version >= 3 && parsed.version <= APP_VERSION && Array.isArray(parsed.tasks) && Array.isArray(parsed.lists)) {
        const migrating = parsed.version < APP_VERSION;
        // Only build the demo seed when it is needed. This keeps startup fast for saved workspaces.
        const needsSeed = migrating || !parsed.boards || !parsed.classes || !parsed.classRecords || !parsed.transactions || !parsed.wishlist || !parsed.loans || !parsed.diaries;
        const seed = needsSeed ? createSeedData() : null;
        const migratedTasks = migrating
          ? parsed.tasks.map((task) => {
              if (task.boardId) return task;
              const seeded = seed?.tasks.find((t) => t.id === task.id);
              return seeded?.boardId ? { ...task, boardId: seeded.boardId, columnId: seeded.columnId } : task;
            })
          : parsed.tasks;
        const loaded: AppData = {
          ...parsed,
          version: APP_VERSION,
          tasks: migratedTasks,
          settings: mergeSettings(parsed.settings),
          habits: parsed.habits ?? [],
          countdowns: parsed.countdowns ?? [],
          filters: parsed.filters ?? [],
          boards: parsed.boards ?? seed?.boards ?? [],
          classes: parsed.classes ?? seed?.classes ?? [],
          classRecords: parsed.classRecords ?? seed?.classRecords ?? [],
          transactions: parsed.transactions ?? seed?.transactions ?? [],
          wishlist: parsed.wishlist ?? seed?.wishlist ?? [],
          loans: parsed.loans ?? seed?.loans ?? [],
          diaries: parsed.diaries ?? seed?.diaries ?? [],
          diaryFonts: parsed.diaryFonts ?? [],
          diaryFiles: parsed.diaryFiles ?? [],
          focusSessions: parsed.focusSessions ?? [],
          calendarFeeds: parsed.calendarFeeds ?? [],
          collaborators: parsed.collaborators ?? [],
          taskHistory: parsed.taskHistory ?? [],
          budgets: parsed.budgets ?? {},
        };
        return syncMeCollaborator(loaded, loaded.profile);
      }
    }
  } catch {
    // A broken save should never stop the app from opening.
  }
  return createSeedData();
}

/** The current user as shown in the UI: collaborator entry plus the latest account name, email, and photo. */
export function currentUser(data: AppData): Collaborator | undefined {
  const base = data.collaborators.find((c) => c.id === data.currentUserId);
  if (!base) return base;
  const profile = data.profile;
  const name = (profile?.name ?? '').trim();
  const email = (profile?.email ?? '').trim();
  const avatar = profile?.avatar;
  if (!name && !email && !avatar) return base;
  const nextName = name || base.name;
  return {
    ...base,
    name: nextName,
    email: email || base.email,
    initials: name ? initialsOf(nextName, base.initials) : base.initials,
    avatar: avatar || undefined,
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(loadData);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const undoHistory = useRef<{ message: string; undo: () => void }[]>([]);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as AppData;
        if (parsed && parsed.version && Array.isArray(parsed.tasks)) {
          dataRef.current = parsed;
          setData(parsed);
        }
      } catch {
        // ignore a broken value from another tab
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    // Save after a short pause so typing in long notes or diary entries stays smooth.
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(dataRef.current));
        // Keep a recent automatic backup. It runs at most twice a day.
        maybeAutoBackup(dataRef.current);
      } catch {
        setToast({ id: Date.now(), message: 'Storage is full. Remove a large attachment or export a backup.', tone: 'warning' });
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [data]);

  useEffect(() => {
    const flush = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(dataRef.current));
      } catch {
        // Storage failures are reported by the debounced save.
      }
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
    };
  }, []);

  const showToast = useCallback((next: ToastState, ms: number) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  const undoLast = useCallback(() => {
    const entry = undoHistory.current.pop();
    if (!entry) return;
    entry.undo();
    const prev = undoHistory.current[undoHistory.current.length - 1];
    showToast(
      { id: Date.now(), message: `Undid: ${entry.message}`, tone: 'default', undo: prev ? undoLast : undefined },
      prev ? 15000 : 4000,
    );
  }, [showToast]);

  const notify = useCallback((message: string, tone: ToastState['tone'] = 'default', undo?: () => void) => {
    if (undo) {
      undoHistory.current.push({ message, undo });
      if (undoHistory.current.length > 15) undoHistory.current.shift();
    }
    showToast({ id: Date.now(), message, tone, undo: undo ? undoLast : undefined }, undo ? 15000 : 3200);
  }, [showToast, undoLast]);

  const addTask = useCallback<StoreValue['addTask']>((input, silent = false) => {
    const current = dataRef.current;
    const task: Task = {
      id: uid('task'),
      notes: '',
      listId: current.lists.some((l) => l.id === input.listId) ? (input.listId as string) : 'inbox',
      completed: false,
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
      createdAt: new Date().toISOString(),
      order: current.tasks.reduce((max, t) => Math.max(max, t.order), 0) + 1,
      ...input,
    };
    setData((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
    if (!silent) {
      const listName = current.lists.find((l) => l.id === task.listId)?.name ?? 'Inbox';
      notify(`Task added to ${listName}`, 'success');
    }
    return task;
  }, [notify]);

  const recordHistory = (prev: AppData, entry: Omit<TaskHistoryEntry, 'id' | 'at'>): AppData => ({
    ...prev,
    taskHistory: [
      { id: uid('hist'), at: new Date().toISOString(), ...entry },
      ...(prev.taskHistory ?? []),
    ].slice(0, 200),
  });

  const updateTask = useCallback<StoreValue['updateTask']>((id, patch) => {
    setData((prev) => {
      const target = prev.tasks.find((t) => t.id === id);
      let next: AppData = { ...prev, tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) };
      const timeChanged = !!target && (patch.dueDate !== undefined || patch.dueTime !== undefined || patch.startDate !== undefined || patch.endDate !== undefined) && (patch.dueDate !== target.dueDate || patch.dueTime !== target.dueTime || patch.startDate !== target.startDate || patch.endDate !== target.endDate);
      if (target && timeChanged) {
        const date = patch.dueDate ?? target.dueDate;
        const time = patch.dueTime ?? target.dueTime;
        next = recordHistory(next, { taskId: id, title: target.title, action: 'moved', detail: `${date ?? 'No date'}${time ? ` ${time}` : ''}` });
      }
      return next;
    });
  }, []);

  const toggleTask = useCallback<StoreValue['toggleTask']>((id) => {
    const current = dataRef.current;
    const task = current.tasks.find((t) => t.id === id);
    if (!task) return;

    if (task.completed) {
      updateTask(id, { completed: false, completedAt: undefined });
      return;
    }

    const completedAt = new Date().toISOString();
    let next: Task | null = null;

    if (task.repeat !== 'none') {
      const todayKey = dateKey();
      // Start from the original repeat date when one occurrence was moved.
      const baseDue = task.repeatAnchorDate ?? task.dueDate ?? todayKey;
      // Never land on a date that is still missed or before the current task.
      const afterKey = task.dueDate && task.dueDate > todayKey ? task.dueDate : todayKey;
      const nextDue = nextRepeatDateKey(task.repeat, baseDue, repeatEveryValue(task.repeatEvery), afterKey, task.repeatDays);
      const diff = task.dueDate ? daysBetween(task.dueDate, nextDue) : 0;
      next = {
        ...task,
        id: uid('task'),
        completed: false,
        completedAt: undefined,
        dueDate: nextDue,
        repeatAnchorDate: undefined,
        startDate: task.startDate ? addDaysKey(task.startDate, diff) : undefined,
        endDate: task.endDate ? addDaysKey(task.endDate, diff) : undefined,
        subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
        comments: [],
        createdAt: completedAt,
        order: current.tasks.reduce((max, t) => Math.max(max, t.order), 0) + 1,
      };
    }

    setData((prev) => {
      const updated = prev.tasks.map((t) => (t.id === id ? { ...t, completed: true, completedAt } : t));
      const withTasks: AppData = { ...prev, tasks: next ? [...updated, next] : updated };
      return recordHistory(withTasks, { taskId: id, title: task.title, action: 'completed' });
    });

    if (next?.dueDate) notify(`Nice work. Next repeat: ${prettyDay(next.dueDate)}`, 'success');
  }, [notify, updateTask]);

  const skipRepeatOccurrence = useCallback<StoreValue['skipRepeatOccurrence']>((id) => {
    const task = dataRef.current.tasks.find((t) => t.id === id);
    if (!task || task.repeat === 'none') return;
    const todayKey = dateKey();
    const baseDue = task.repeatAnchorDate ?? task.dueDate ?? todayKey;
    const afterKey = task.dueDate && task.dueDate > todayKey ? task.dueDate : todayKey;
    const nextDue = nextRepeatDateKey(task.repeat, baseDue, repeatEveryValue(task.repeatEvery), afterKey, task.repeatDays);
    const diff = task.dueDate ? daysBetween(task.dueDate, nextDue) : 0;
    setData((prev) => recordHistory(prev, { taskId: id, title: task.title, action: 'skipped', detail: `Next: ${nextDue}` }));
    updateTask(id, {
      dueDate: nextDue,
      repeatAnchorDate: undefined,
      startDate: task.startDate ? addDaysKey(task.startDate, diff) : undefined,
      endDate: task.endDate ? addDaysKey(task.endDate, diff) : undefined,
    });
    notify(`Skipped this time. Next: ${prettyDay(nextDue)}`, 'success');
  }, [notify, updateTask]);

  const markTaskWontDo = useCallback<StoreValue['markTaskWontDo']>((id) => {
    setData((prev) => {
      const target = prev.tasks.find((t) => t.id === id);
      const withTasks: AppData = {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, wontDo: true, wontDoAt: new Date().toISOString(), completed: false, completedAt: undefined } : t)),
      };
      return target ? recordHistory(withTasks, { taskId: id, title: target.title, action: 'wontdo' }) : withTasks;
    });
    notify('Task marked as won\'t do', 'warning');
  }, [notify]);

  const clearCompletedTasks = useCallback<StoreValue['clearCompletedTasks']>(() => {
    setData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => !t.completed) }));
    notify('Completed tasks cleared');
  }, [notify]);

  const clearWontDoTasks = useCallback<StoreValue['clearWontDoTasks']>(() => {
    setData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => !t.wontDo) }));
    notify('Won\'t do tasks cleared');
  }, [notify]);

  const deleteTask = useCallback<StoreValue['deleteTask']>((id) => {
    setData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
    notify('Task deleted');
  }, [notify]);

  const deleteTasks = useCallback<StoreValue['deleteTasks']>((ids) => {
    if (ids.length === 0) return;
    const set = new Set(ids);
    setData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => !set.has(t.id)) }));
    notify(ids.length === 1 ? 'Task deleted' : `${ids.length} tasks deleted`);
  }, [notify]);

  const completeTasks = useCallback<StoreValue['completeTasks']>((ids) => {
    if (ids.length === 0) return;
    const set = new Set(ids);
    const nowIso = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (set.has(t.id) ? { ...t, completed: true, completedAt: nowIso, wontDo: false, wontDoAt: undefined } : t)),
    }));
    notify(ids.length === 1 ? 'Task completed' : `${ids.length} tasks completed`, 'success');
  }, [notify]);

  const markTasksWontDo = useCallback<StoreValue['markTasksWontDo']>((ids) => {
    if (ids.length === 0) return;
    const set = new Set(ids);
    const nowIso = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (set.has(t.id) ? { ...t, wontDo: true, wontDoAt: nowIso, completed: false, completedAt: undefined } : t)),
    }));
    notify(ids.length === 1 ? 'Task marked as won\'t do' : `${ids.length} tasks marked as won\'t do`, 'warning');
  }, [notify]);

  const duplicateTask = useCallback<StoreValue['duplicateTask']>((id) => {
    const current = dataRef.current;
    const source = current.tasks.find((t) => t.id === id);
    if (!source) return;
    const copy: Task = {
      ...source,
      id: uid('task'),
      title: `${source.title} (copy)`,
      completed: false,
      completedAt: undefined,
      subtasks: source.subtasks.map((s) => ({ ...newSubtask(s.title), done: s.done })),
      comments: [],
      createdAt: new Date().toISOString(),
      order: current.tasks.reduce((max, t) => Math.max(max, t.order), 0) + 1,
    };
    setData((prev) => ({ ...prev, tasks: [copy, ...prev.tasks] }));
    notify('Task duplicated', 'success');
  }, [notify]);

  const addList = useCallback<StoreValue['addList']>((input) => {
    const list: TaskList = { id: uid('list'), members: [dataRef.current.currentUserId], description: '', ...input };
    setData((prev) => ({ ...prev, lists: [...prev.lists, list] }));
    notify(`${list.name} list created`, 'success');
    return list;
  }, [notify]);

  const updateList = useCallback<StoreValue['updateList']>((id, patch) => {
    setData((prev) => ({ ...prev, lists: prev.lists.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  }, []);

  const deleteList = useCallback<StoreValue['deleteList']>((id) => {
    if (id === 'inbox') return;
    setData((prev) => ({
      ...prev,
      lists: prev.lists.filter((l) => l.id !== id),
      tasks: prev.tasks.map((t) => (t.listId === id ? { ...t, listId: 'inbox' } : t)),
      filters: prev.filters.map((f) => ({ ...f, listIds: f.listIds.filter((lid) => lid !== id) })),
    }));
    notify('List deleted. Its tasks moved to Inbox.');
  }, [notify]);

  const addFilter = useCallback<StoreValue['addFilter']>((input) => {
    const filter: CustomFilter = { id: uid('filter'), ...input };
    setData((prev) => ({ ...prev, filters: [...prev.filters, filter] }));
    notify(`Filter “${filter.name}” saved`, 'success');
    return filter;
  }, [notify]);

  const updateFilter = useCallback<StoreValue['updateFilter']>((id, patch) => {
    setData((prev) => ({ ...prev, filters: prev.filters.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
    notify('Filter updated', 'success');
  }, [notify]);

  const deleteFilter = useCallback<StoreValue['deleteFilter']>((id) => {
    setData((prev) => ({ ...prev, filters: prev.filters.filter((f) => f.id !== id) }));
    notify('Filter deleted');
  }, [notify]);

  const addHabit = useCallback<StoreValue['addHabit']>((input) => {
    const habit: Habit = { id: uid('habit'), log: {}, createdAt: new Date().toISOString(), ...input };
    setData((prev) => ({ ...prev, habits: [...prev.habits, habit] }));
    notify(`Habit “${habit.name}” added`, 'success');
    return habit;
  }, [notify]);

  const updateHabit = useCallback<StoreValue['updateHabit']>((id, patch) => {
    setData((prev) => ({ ...prev, habits: prev.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)) }));
  }, []);

  const deleteHabit = useCallback<StoreValue['deleteHabit']>((id) => {
    setData((prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== id) }));
    notify('Habit deleted');
  }, [notify]);

  const toggleHabit = useCallback<StoreValue['toggleHabit']>((id, key) => {
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== id) return h;
        const log = { ...h.log };
        const kind = habitKind(h);
        if (isGoal(h)) {
          if (log[key]) delete log[key];
          else log[key] = true;
          return { ...h, log };
        }
        if (kind === 'count') {
          const current = habitRawValue(h, key);
          const target = habitCountTarget(h);
          const next = current + 1;
          if (next > target) delete log[key];
          else log[key] = next;
          return { ...h, log };
        }
        if (kind === 'duration') {
          const done = habitRawValue(h, key) >= habitDurationTarget(h);
          if (done) delete log[key];
          else log[key] = habitDurationTarget(h);
          return { ...h, log };
        }
        if (h.defaultDone) {
          if (log[key] === false) delete log[key];
          else log[key] = false;
          return { ...h, log };
        }
        if (log[key]) delete log[key];
        else log[key] = true;
        return { ...h, log };
      }),
    }));
  }, []);

  const setHabitValue = useCallback<StoreValue['setHabitValue']>((id, key, value) => {
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== id) return h;
        const log = { ...h.log };
        if (value === null) delete log[key];
        else log[key] = value;
        return { ...h, log };
      }),
    }));
  }, []);

  const addHabitProgress = useCallback<StoreValue['addHabitProgress']>((id, key, delta) => {
    setData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== id) return h;
        const log = { ...h.log };
        const next = Math.max(0, Math.round((habitRawValue(h, key) + delta) * 10) / 10);
        if (next <= 0) delete log[key];
        else log[key] = next;
        return { ...h, log };
      }),
    }));
  }, []);

  const addCountdown = useCallback<StoreValue['addCountdown']>((input) => {
    const event: CountdownEvent = { id: uid('event'), ...input };
    setData((prev) => ({ ...prev, countdowns: [...prev.countdowns, event] }));
    notify(`Countdown “${event.title}” added`, 'success');
    return event;
  }, [notify]);

  const updateCountdown = useCallback<StoreValue['updateCountdown']>((id, patch) => {
    setData((prev) => ({ ...prev, countdowns: prev.countdowns.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  }, []);

  const deleteCountdown = useCallback<StoreValue['deleteCountdown']>((id) => {
    setData((prev) => ({ ...prev, countdowns: prev.countdowns.filter((c) => c.id !== id) }));
    notify('Countdown removed');
  }, [notify]);

  const addCalendarFeed = useCallback<StoreValue['addCalendarFeed']>((input) => {
    const palette = ['#4f6ef7', '#0e9f76', '#d98a12', '#8b5cf6', '#ef7a6b', '#0ea5b7'];
    const url = normalizeIcsUrl(input.url);
    const feed: CalendarFeed = {
      id: uid('feed'),
      name: (input.name ?? '').trim() || feedNameFromUrl(url),
      url,
      listId: dataRef.current.lists.some((l) => l.id === input.listId) ? input.listId : dataRef.current.lists[0]?.id ?? 'inbox',
      color: palette[dataRef.current.calendarFeeds.length % palette.length],
    };
    setData((prev) => ({ ...prev, calendarFeeds: [...prev.calendarFeeds, feed] }));
    notify(`Calendar “${feed.name}” added`, 'success');
    return feed;
  }, [notify]);

  const updateCalendarFeed = useCallback<StoreValue['updateCalendarFeed']>((id, patch) => {
    setData((prev) => ({ ...prev, calendarFeeds: prev.calendarFeeds.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  }, []);

  const deleteCalendarFeed = useCallback<StoreValue['deleteCalendarFeed']>((id) => {
    setData((prev) => ({
      ...prev,
      calendarFeeds: prev.calendarFeeds.filter((f) => f.id !== id),
      tasks: prev.tasks.filter((t) => !(t.ics?.feedId === id && !t.completed)),
    }));
    notify('Calendar removed');
  }, [notify]);

  const syncCalendarFeed = useCallback<StoreValue['syncCalendarFeed']>(async (id) => {
    const feed = dataRef.current.calendarFeeds.find((f) => f.id === id);
    if (!feed) return { ok: false, message: 'Calendar not found.' };
    try {
      const text = await fetchIcsText(feed.url);
      const occurrences = expandIcs(text, { from: new Date(), days: 90 });
      let added = 0;
      let updated = 0;
      let removed = 0;
      const syncedAt = new Date().toISOString();
      setData((prev) => {
        const target = prev.calendarFeeds.find((f) => f.id === id) ?? feed;
        const merged = applyFeedOccurrences(prev.tasks, target, occurrences, new Date());
        added = merged.added;
        updated = merged.updated;
        removed = merged.removed;
        return {
          ...prev,
          tasks: merged.tasks,
          calendarFeeds: prev.calendarFeeds.map((f) =>
            f.id === id ? { ...f, lastSyncedAt: syncedAt, lastError: undefined, eventCount: occurrences.length } : f,
          ),
        };
      });
      notify(
        occurrences.length === 0
          ? `“${feed.name}” has no events in the next 90 days`
          : `“${feed.name}” synced · ${occurrences.length} ${occurrences.length === 1 ? 'event' : 'events'}${added ? ` · ${added} new task${added === 1 ? '' : 's'}` : ''}`,
        'success',
      );
      return { ok: true, count: occurrences.length, added, updated, removed };
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : 'Could not load that calendar link.';
      setData((prev) => ({
        ...prev,
        calendarFeeds: prev.calendarFeeds.map((f) => (f.id === id ? { ...f, lastError: message } : f)),
      }));
      notify(message, 'warning');
      return { ok: false, message };
    }
  }, [notify]);

  const syncAllCalendarFeeds = useCallback<StoreValue['syncAllCalendarFeeds']>(async () => {
    const feeds = dataRef.current.calendarFeeds;
    if (feeds.length === 0) {
      notify('Add a calendar link first.');
      return { ok: false, reached: 0, failed: 0, message: 'No calendars yet.' };
    }
    let reached = 0;
    let failed = 0;
    let added = 0;
    let updated = 0;
    for (const feed of feeds) {
      const result = await syncCalendarFeed(feed.id);
      if (result.ok) {
        reached += 1;
        added += result.added ?? 0;
        updated += result.updated ?? 0;
      } else {
        failed += 1;
      }
    }
    return { ok: failed === 0, reached, failed, added, updated };
  }, [notify, syncCalendarFeed]);

  const columnColors = ['#4f6ef7', '#0e9f76', '#d98a12', '#8b5cf6', '#ef7a6b', '#64748b'];

  const addBoard = useCallback<StoreValue['addBoard']>((name) => {
    const board: KanbanBoard = {
      id: uid('board'),
      name: name.trim() || 'Untitled board',
      description: '',
      createdAt: new Date().toISOString(),
      columns: [
        { id: uid('col'), title: 'To do', color: '#64748b' },
        { id: uid('col'), title: 'In progress', color: '#4f6ef7' },
        { id: uid('col'), title: 'Done', color: '#0e9f76' },
      ],
    };
    setData((prev) => ({ ...prev, boards: [...prev.boards, board] }));
    notify(`Board “${board.name}” created`, 'success');
    return board;
  }, [notify]);

  const updateBoard = useCallback<StoreValue['updateBoard']>((id, patch) => {
    setData((prev) => ({ ...prev, boards: prev.boards.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  }, []);

  const deleteBoard = useCallback<StoreValue['deleteBoard']>((id) => {
    setData((prev) => ({
      ...prev,
      boards: prev.boards.filter((b) => b.id !== id),
      tasks: prev.tasks.map((t) => (t.boardId === id ? { ...t, boardId: undefined, columnId: undefined } : t)),
    }));
    notify('Board deleted. Its cards stay in your task lists.');
  }, [notify]);

  const addBoardColumn = useCallback<StoreValue['addBoardColumn']>((boardId, title) => {
    const board = dataRef.current.boards.find((b) => b.id === boardId);
    if (!board) return null;
    const column: KanbanColumn = {
      id: uid('col'),
      title: title.trim() || 'New column',
      color: columnColors[board.columns.length % columnColors.length],
    };
    setData((prev) => ({
      ...prev,
      boards: prev.boards.map((b) => (b.id === boardId ? { ...b, columns: [...b.columns, column] } : b)),
    }));
    return column;
  }, []);

  const updateBoardColumn = useCallback<StoreValue['updateBoardColumn']>((boardId, columnId, patch) => {
    setData((prev) => ({
      ...prev,
      boards: prev.boards.map((b) =>
        b.id === boardId ? { ...b, columns: b.columns.map((c) => (c.id === columnId ? { ...c, ...patch } : c)) } : b,
      ),
    }));
  }, []);

  const deleteBoardColumn = useCallback<StoreValue['deleteBoardColumn']>((boardId, columnId) => {
    setData((prev) => {
      const board = prev.boards.find((b) => b.id === boardId);
      if (!board) return prev;
      const columns = board.columns.filter((c) => c.id !== columnId);
      const fallback = columns[0]?.id;
      return {
        ...prev,
        boards: prev.boards.map((b) => (b.id === boardId ? { ...b, columns } : b)),
        tasks: prev.tasks.map((t) =>
          t.boardId === boardId && t.columnId === columnId
            ? { ...t, columnId: fallback, boardId: fallback ? boardId : undefined }
            : t,
        ),
      };
    });
    notify('Column removed. Cards moved to the first column.');
  }, [notify]);

  const addClass = useCallback<StoreValue['addClass']>((input) => {
    const cls: ClassInfo = {
      ...input,
      name: input.name.trim() || 'Untitled class',
      id: uid('cls'),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, classes: [...prev.classes, cls] }));
    notify(`Course “${cls.name}” added`, 'success');
    return cls;
  }, [notify]);

  const updateClass = useCallback<StoreValue['updateClass']>((id, patch) => {
    setData((prev) => ({ ...prev, classes: prev.classes.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
    notify('Course updated', 'success');
  }, [notify]);

  const deleteClass = useCallback<StoreValue['deleteClass']>((id) => {
    setData((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== id),
      classRecords: prev.classRecords.filter((r) => r.classId !== id),
    }));
    notify('Course deleted');
  }, [notify]);

  const addCourseMark = useCallback<StoreValue['addCourseMark']>((classId, input) => {
    const mark: CourseMark = { id: uid('mark'), ...input };
    setData((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === classId ? { ...c, marks: [...(c.marks ?? []), mark] } : c)),
    }));
    notify('Mark added', 'success');
    return mark;
  }, [notify]);

  const updateCourseMark = useCallback<StoreValue['updateCourseMark']>((classId, markId, patch) => {
    setData((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === classId ? { ...c, marks: (c.marks ?? []).map((m) => (m.id === markId ? { ...m, ...patch } : m)) } : c,
      ),
    }));
  }, []);

  const deleteCourseMark = useCallback<StoreValue['deleteCourseMark']>((classId, markId) => {
    setData((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === classId ? { ...c, marks: (c.marks ?? []).filter((m) => m.id !== markId) } : c,
      ),
    }));
    notify('Mark removed');
  }, [notify]);

  const updateProfile = useCallback<StoreValue['updateProfile']>((patch) => {
    setData((prev) => {
      const profile: Profile = Object.assign(
        { name: '', email: '', phone: '', bio: '', location: '', birthday: '', school: '', major: '', hobbies: '', emergencyContact: '', notes: '', updatedAt: new Date().toISOString() },
        prev.profile ?? {},
        patch,
        { updatedAt: new Date().toISOString() },
      );
      return syncMeCollaborator({ ...prev, profile }, profile);
    });
  }, []);

  const markClass = useCallback<StoreValue['markClass']>((classId, date, status, kind = 'regular', patch = {}) => {
    setData((prev) => {
      const existing = prev.classRecords.find((r) => r.classId === classId && r.date === date);
      if (existing) {
        return {
          ...prev,
          classRecords: prev.classRecords.map((r) =>
            r.id === existing.id ? { ...r, ...patch, status, kind: existing.kind === 'extra' ? 'extra' : kind } : r,
          ),
        };
      }
      const record: ClassRecord = { id: uid('cr'), classId, date, status, kind, ...patch };
      return { ...prev, classRecords: [...prev.classRecords, record] };
    });
  }, []);

  const clearClassMark = useCallback<StoreValue['clearClassMark']>((classId, date) => {
    setData((prev) => ({
      ...prev,
      classRecords: prev.classRecords.filter((r) => !(r.classId === classId && r.date === date)),
    }));
  }, []);

  const addExtraClass = useCallback<StoreValue['addExtraClass']>((classId, date) => {
    const current = dataRef.current;
    const cls = current.classes.find((c) => c.id === classId);
    if (!cls) return false;
    const dow = parseKey(date).getDay();
    const regular = date >= cls.startDate && cls.days.includes(dow);
    if (regular) {
      notify(`${cls.name} already has a session on ${prettyDay(date)}`);
      return false;
    }
    if (current.classRecords.some((r) => r.classId === classId && r.date === date)) {
      notify(`${cls.name} already has a session on ${prettyDay(date)}`);
      return false;
    }
    const record: ClassRecord = { id: uid('cr'), classId, date, kind: 'extra' };
    setData((prev) => ({ ...prev, classRecords: [...prev.classRecords, record] }));
    notify(`Extra ${cls.name} session added on ${prettyDay(date)}`, 'success');
    return true;
  }, [notify]);

  const rescheduleClass = useCallback<StoreValue['rescheduleClass']>((classId, from, to) => {
    const current = dataRef.current;
    const cls = current.classes.find((c) => c.id === classId);
    if (!cls || !from || !to) return false;
    if (from === to) {
      notify('Pick a different day for the session', 'warning');
      return false;
    }
    const fromRegular = from >= cls.startDate && cls.days.includes(parseKey(from).getDay());
    const originExists = fromRegular || current.classRecords.some((r) => r.classId === classId && r.date === from && r.kind === 'extra');
    if (!originExists) {
      notify(`No ${cls.name} session on ${prettyDay(from)} to move`, 'warning');
      return false;
    }
    const destExisting = current.classRecords.find((r) => r.classId === classId && r.date === to);
    if (destExisting && destExisting.status && destExisting.status !== 'cancelled') {
      notify(`${cls.name} already has a marked session on ${prettyDay(to)}`, 'warning');
      return false;
    }
    const destRegular = to >= cls.startDate && cls.days.includes(parseKey(to).getDay());
    setData((prev) => {
      let records = [...prev.classRecords];
      // If this session was already moved once, clear the old destination so it does not stay unmarked.
      records = records.filter((r) => !(r.classId === classId && r.movedFrom === from && r.date !== to && !r.status));
      records = records.map((r) => (r.classId === classId && r.movedFrom === from && r.date !== to ? { ...r, movedFrom: undefined } : r));
      const origin = records.find((r) => r.classId === classId && r.date === from);
      if (origin) {
        records = records.map((r) => (r.id === origin.id ? { ...r, status: 'cancelled' as ClassMark, movedTo: to } : r));
      } else {
        records.push({ id: uid('cr'), classId, date: from, kind: 'regular', status: 'cancelled', movedTo: to });
      }
      const dest = records.find((r) => r.classId === classId && r.date === to);
      if (dest) {
        records = records.map((r) => (r.id === dest.id ? { ...r, status: undefined, kind: destRegular ? 'regular' : 'extra', movedFrom: from } : r));
      } else {
        records.push({ id: uid('cr'), classId, date: to, kind: destRegular ? 'regular' : 'extra', movedFrom: from });
      }
      return { ...prev, classRecords: records };
    });
    notify(`${cls.name} moved from ${prettyDay(from)} to ${prettyDay(to)}`, 'success');
    return true;
  }, [notify]);

  const addLoan = useCallback<StoreValue['addLoan']>((input) => {
    const loan: LoanItem = {
      returned: false,
      createdAt: new Date().toISOString(),
      date: dateKey(),
      ...input,
      id: uid('loan'),
      item: input.item.trim() || 'Untitled item',
      person: input.person.trim() || 'Unknown person',
      description: input.description?.trim() || '',
    };
    setData((prev) => ({ ...prev, loans: [loan, ...prev.loans] }));
    notify(`${loan.direction === 'lent' ? 'Lent' : 'Borrowed'} item saved`, 'success');
    return loan;
  }, [notify]);

  const updateLoan = useCallback<StoreValue['updateLoan']>((id, patch) => {
    setData((prev) => ({
      ...prev,
      loans: prev.loans.map((l) =>
        l.id === id ? { ...l, ...patch, returnedAt: patch.returned === true ? new Date().toISOString() : patch.returned === false ? undefined : (patch.returnedAt ?? l.returnedAt) } : l,
      ),
    }));
  }, []);

  const deleteLoan = useCallback<StoreValue['deleteLoan']>((id) => {
    setData((prev) => ({ ...prev, loans: prev.loans.filter((l) => l.id !== id) }));
    notify('Item removed');
  }, [notify]);

  const addDiary = useCallback<StoreValue['addDiary']>((input) => {
    const nowIso = new Date().toISOString();
    const entry: DiaryEntry = {
      title: '',
      content: '',
      font: 'serif',
      color: '#1b2033',
      style: 'card',
      images: [],
      ...input,
      id: uid('diary'),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setData((prev) => ({ ...prev, diaries: [entry, ...prev.diaries] }));
    return entry;
  }, []);

  const updateDiary = useCallback<StoreValue['updateDiary']>((id, patch) => {
    setData((prev) => ({
      ...prev,
      diaries: prev.diaries.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d)),
    }));
  }, []);

  const deleteDiary = useCallback<StoreValue['deleteDiary']>((id) => {
    setData((prev) => ({ ...prev, diaries: prev.diaries.filter((d) => d.id !== id) }));
    notify('Diary entry deleted');
  }, [notify]);

  const deleteDiaries = useCallback<StoreValue['deleteDiaries']>((ids) => {
    if (ids.length === 0) return;
    const set = new Set(ids);
    setData((prev) => ({ ...prev, diaries: prev.diaries.filter((d) => !set.has(d.id)) }));
    notify(ids.length === 1 ? 'Diary entry deleted' : `${ids.length} diary entries deleted`);
  }, [notify]);

  const addDiaryFont = useCallback<StoreValue['addDiaryFont']>((input) => {
    const font: DiaryFontFile = { id: uid('font'), ...input };
    setData((prev) => ({ ...prev, diaryFonts: [...(prev.diaryFonts ?? []), font] }));
    notify(`Font “${font.name}” imported`, 'success');
    return font;
  }, [notify]);

  const deleteDiaryFont = useCallback<StoreValue['deleteDiaryFont']>((id) => {
    setData((prev) => ({ ...prev, diaryFonts: (prev.diaryFonts ?? []).filter((f) => f.id !== id) }));
    notify('Font removed');
  }, [notify]);

  const addDiaryFile = useCallback<StoreValue['addDiaryFile']>((input) => {
    const file: Attachment = { id: uid('diaryfile'), ...input };
    setData((prev) => ({ ...prev, diaryFiles: [...(prev.diaryFiles ?? []), file] }));
    notify(`File “${file.name}” added to the diary`, 'success');
    return file;
  }, [notify]);

  const deleteDiaryFile = useCallback<StoreValue['deleteDiaryFile']>((id) => {
    setData((prev) => ({ ...prev, diaryFiles: (prev.diaryFiles ?? []).filter((f) => f.id !== id) }));
    notify('File removed');
  }, [notify]);

  const addTransaction = useCallback<StoreValue['addTransaction']>((input) => {
    const tx: Transaction = {
      ...input,
      id: uid('tx'),
      note: input.note.trim(),
      amount: Math.max(0, Math.round(input.amount * 100) / 100),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
    notify(`${tx.type === 'income' ? 'Income' : 'Expense'} added`, 'success');
    return tx;
  }, [notify]);

  const deleteTransaction = useCallback<StoreValue['deleteTransaction']>((id) => {
    setData((prev) => ({ ...prev, transactions: prev.transactions.filter((t) => t.id !== id) }));
    notify('Transaction removed');
  }, [notify]);

  const addWish = useCallback<StoreValue['addWish']>((input) => {
    const colors = ['#4f6ef7', '#ef7a6b', '#0e9f76', '#8b5cf6', '#d98a12', '#db4b8a'];
    const wish: WishItem = {
      color: colors[dataRef.current.wishlist.length % colors.length],
      note: '',
      ...input,
      name: input.name.trim() || 'My wish',
      target: Math.max(1, Math.round(input.target * 100) / 100),
      saved: Math.max(0, Math.round((input.saved ?? 0) * 100) / 100),
      id: uid('wish'),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, wishlist: [wish, ...prev.wishlist] }));
    notify(`Wish “${wish.name}” added`, 'success');
    return wish;
  }, [notify]);

  const updateWish = useCallback<StoreValue['updateWish']>((id, patch) => {
    setData((prev) => ({
      ...prev,
      wishlist: prev.wishlist.map((w) => {
        if (w.id !== id) return w;
        const next = { ...w, ...patch };
        return {
          ...next,
          name: next.name.trim() || w.name,
          target: Math.max(1, Math.round(next.target * 100) / 100),
          saved: Math.max(0, Math.round(next.saved * 100) / 100),
        };
      }),
    }));
  }, []);

  const deleteWish = useCallback<StoreValue['deleteWish']>((id) => {
    setData((prev) => ({ ...prev, wishlist: prev.wishlist.filter((w) => w.id !== id) }));
    notify('Wish removed');
  }, [notify]);

  const allocateToWish = useCallback<StoreValue['allocateToWish']>((id, delta) => {
    const wish = dataRef.current.wishlist.find((w) => w.id === id);
    if (!wish || !Number.isFinite(delta) || delta === 0) return;
    const next = Math.max(0, Math.round((wish.saved + delta) * 100) / 100);
    setData((prev) => ({ ...prev, wishlist: prev.wishlist.map((w) => (w.id === id ? { ...w, saved: next } : w)) }));
    if (delta > 0 && wish.saved < wish.target && next >= wish.target) notify(`“${wish.name}” is fully funded`, 'success');
    else notify(delta > 0 ? `Saved toward “${wish.name}”` : `Released savings from “${wish.name}”`, 'success');
  }, [notify]);

  const addFocusSession = useCallback<StoreValue['addFocusSession']>((input) => {
    const endedAt = input.endedAt ?? new Date().toISOString();
    const session: FocusSession = {
      id: uid('focus'),
      taskId: input.taskId,
      minutes: Math.max(1, Math.round(input.minutes)),
      endedAt,
      startedAt: input.startedAt,
      kind: input.kind ?? 'pomodoro',
      segments: input.segments,
    };
    setData((prev) => ({ ...prev, focusSessions: [...prev.focusSessions, session] }));
    return session;
  }, []);

  const deleteFocusSession = useCallback<StoreValue['deleteFocusSession']>((id) => {
    setData((prev) => ({ ...prev, focusSessions: prev.focusSessions.filter((s) => s.id !== id) }));
  }, []);

  const addCollaborator = useCallback<StoreValue['addCollaborator']>((input) => {
    const initials = initialsOf(input.name);
    const palette = ['#4f6ef7', '#ef7a6b', '#0e9f76', '#d98a12', '#8b5cf6', '#0ea5b7', '#db4b8a'];
    const person: Collaborator = {
      id: uid('user'),
      name: input.name.trim(),
      email: input.email.trim(),
      initials,
      color: palette[dataRef.current.collaborators.length % palette.length],
    };
    setData((prev) => ({ ...prev, collaborators: [...prev.collaborators, person] }));
    return person;
  }, []);

  const updateSettings = useCallback<StoreValue['updateSettings']>((patch) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const updateBudgets = useCallback<StoreValue['updateBudgets']>((patch) => {
    setData((prev) => ({ ...prev, budgets: { ...(prev.budgets ?? {}), ...patch } }));
  }, []);

  const importData = useCallback<StoreValue['importData']>((raw) => {
    try {
      const outer = raw as Partial<AppData> & { kind?: string; data?: Partial<AppData> };
      const obj: Partial<AppData> = outer && outer.kind === 'backup' && outer.data ? outer.data : outer;
      if (!obj || !Array.isArray(obj.tasks) || !Array.isArray(obj.lists) || obj.lists.length === 0) return false;
      const next: AppData = {
        ...createSeedData(),
        ...obj,
        profile: obj.profile,
        version: APP_VERSION,
        settings: mergeSettings(obj.settings),
        habits: obj.habits ?? [],
        countdowns: obj.countdowns ?? [],
        filters: obj.filters ?? [],
        boards: obj.boards ?? [],
        classes: obj.classes ?? [],
        classRecords: obj.classRecords ?? [],
        transactions: obj.transactions ?? [],
        wishlist: obj.wishlist ?? [],
        loans: obj.loans ?? [],
        diaries: obj.diaries ?? [],
        diaryFonts: obj.diaryFonts ?? [],
        diaryFiles: obj.diaryFiles ?? [],
        focusSessions: obj.focusSessions ?? [],
        calendarFeeds: obj.calendarFeeds ?? [],
        collaborators: obj.collaborators ?? [],
        currentUserId: obj.currentUserId ?? 'u-alex',
      };
      setData(syncMeCollaborator(next, next.profile));
      notify('Backup imported', 'success');
      return true;
    } catch {
      return false;
    }
  }, [notify]);

  const resetData = useCallback(() => {
    setData(createSeedData());
    try {
      localStorage.removeItem(FIRED_KEY);
    } catch {
      // ignore
    }
    notify('Demo workspace restored', 'success');
  }, [notify]);

  const clearData = useCallback(() => {
    const current = dataRef.current;
    setData({
      version: APP_VERSION,
      lists: [{ id: 'inbox', name: 'Inbox', color: '#64748b', icon: 'Inbox', background: 'mist', members: [current.currentUserId] }],
      tasks: [],
      habits: [],
      countdowns: [],
      filters: [],
      boards: [],
      classes: [],
      classRecords: [],
      transactions: [],
      wishlist: [],
      loans: [],
      diaries: [],
      diaryFonts: current.diaryFonts ?? [],
      diaryFiles: [],
      focusSessions: [],
      calendarFeeds: [],
      collaborators: current.collaborators,
      currentUserId: current.currentUserId,
      settings: { ...current.settings, timeline: { ...current.settings.timeline } },
    });
    try {
      localStorage.removeItem(FIRED_KEY);
    } catch {
      // ignore
    }
    notify('All workspace data cleared', 'success');
  }, [notify]);

  const value = useMemo<StoreValue>(
    () => ({
      data,
      addTask,
      updateTask,
      toggleTask,
      skipRepeatOccurrence,
      markTaskWontDo,
      clearCompletedTasks,
      clearWontDoTasks,
      deleteTask,
      deleteTasks,
      completeTasks,
      markTasksWontDo,
      duplicateTask,
      addList,
      updateList,
      deleteList,
      addFilter,
      updateFilter,
      deleteFilter,
      addHabit,
      updateHabit,
      deleteHabit,
      toggleHabit,
      setHabitValue,
      addHabitProgress,
      addCountdown,
      updateCountdown,
      deleteCountdown,
      addCalendarFeed,
      updateCalendarFeed,
      deleteCalendarFeed,
      syncCalendarFeed,
      syncAllCalendarFeeds,
      addBoard,
      updateBoard,
      deleteBoard,
      addBoardColumn,
      updateBoardColumn,
      deleteBoardColumn,
      addClass,
      updateClass,
      deleteClass,
      addCourseMark,
      updateCourseMark,
      deleteCourseMark,
      markClass,
      clearClassMark,
      addExtraClass,
      rescheduleClass,
      addLoan,
      updateLoan,
      deleteLoan,
      addDiary,
      updateDiary,
      deleteDiary,
      deleteDiaries,
      addDiaryFont,
      deleteDiaryFont,
      addDiaryFile,
      deleteDiaryFile,
      addTransaction,
      deleteTransaction,
      addWish,
      updateWish,
      deleteWish,
      allocateToWish,
      addFocusSession,
      deleteFocusSession,
      addCollaborator,
      updateSettings,
      updateBudgets,
      updateProfile,
      importData,
      resetData,
      clearData,
      notify,
    }),
    [data, addTask, updateTask, toggleTask, skipRepeatOccurrence, markTaskWontDo, clearCompletedTasks, clearWontDoTasks, deleteTask, deleteTasks, completeTasks, markTasksWontDo, duplicateTask, addList, updateList, deleteList, addFilter, updateFilter, deleteFilter, addHabit, updateHabit, deleteHabit, toggleHabit, setHabitValue, addHabitProgress, addCountdown, updateCountdown, deleteCountdown, addCalendarFeed, updateCalendarFeed, deleteCalendarFeed, syncCalendarFeed, syncAllCalendarFeeds, addBoard, updateBoard, deleteBoard, addBoardColumn, updateBoardColumn, deleteBoardColumn, addClass, updateClass, deleteClass, addCourseMark, updateCourseMark, deleteCourseMark, markClass, clearClassMark, addExtraClass, rescheduleClass, addLoan, updateLoan, deleteLoan, addDiary, updateDiary, deleteDiary, deleteDiaries, addDiaryFont, deleteDiaryFont, addDiaryFile, deleteDiaryFile, addTransaction, deleteTransaction, addWish, updateWish, deleteWish, allocateToWish, addFocusSession, deleteFocusSession, addCollaborator, updateSettings, updateBudgets, updateProfile, importData, resetData, clearData, notify],
  );

  return (
    <StoreContext.Provider value={value}>
      {children}
      {toast && (
        <div className={`toast toast-${toast.tone} ${toast.undo ? 'has-undo' : ''}`} role="status" aria-live="polite">
          {toast.tone === 'success' ? <CheckCircle2 size={18} /> : toast.tone === 'warning' ? <TriangleAlert size={18} /> : <Info size={18} />}
          <span>{toast.message}</span>
          {toast.undo && (
            <button className="toast-undo" onClick={() => { const fn = toast.undo; setToast(null); fn?.(); }}>Undo</button>
          )}
          <button className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      )}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
