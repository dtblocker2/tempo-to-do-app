import type { AppData, DiaryEntry, Task, TrashItem } from '../types';

/**
 * Trash helpers. Deleted tasks and diary entries stay here for 30 days so a
 * wrong tap can be undone later. Restoring a task brings it back as active.
 */

export const TRASH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_TRASH_ITEMS = 150;

/** Drop entries older than 30 days and broken entries. */
export function pruneTrash(trash: TrashItem[] | undefined, now = Date.now()): TrashItem[] {
  if (!Array.isArray(trash)) return [];
  const cutoff = now - TRASH_DAYS * DAY_MS;
  return trash
    .filter((entry) => {
      if (!entry || typeof entry.id !== 'string' || (entry.kind !== 'task' && entry.kind !== 'diary') || !entry.data) return false;
      const at = Date.parse(entry.deletedAt);
      return Number.isFinite(at) && at >= cutoff;
    })
    .sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
}

export function taskTrashEntry(task: Task, now = new Date()): TrashItem {
  return {
    id: `trash-task-${task.id}-${now.getTime()}`,
    kind: 'task',
    deletedAt: now.toISOString(),
    title: task.title || 'Untitled task',
    data: task,
  };
}

export function diaryTrashEntry(entry: DiaryEntry, now = new Date()): TrashItem {
  return {
    id: `trash-diary-${entry.id}-${now.getTime()}`,
    kind: 'diary',
    deletedAt: now.toISOString(),
    title: entry.title.trim() || 'Untitled diary entry',
    data: entry,
  };
}

/** Add new entries to the top of Trash, prune old ones, and keep the list small. */
export function withTrashEntries(existing: TrashItem[] | undefined, entries: TrashItem[], now = Date.now()): TrashItem[] {
  return [...entries, ...pruneTrash(existing, now)]
    .sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt))
    .slice(0, MAX_TRASH_ITEMS);
}

/**
 * Put trashed items back into the workspace. A task returns as active. If its
 * list is gone, the task goes to Inbox. A diary entry returns at the top.
 */
export function restoreTrashEntries(data: AppData, entries: TrashItem[], now = Date.now()): AppData {
  const ids = new Set(entries.map((e) => e.id));
  let tasks = data.tasks;
  let diaries = data.diaries;
  for (const entry of entries) {
    if (entry.kind === 'task') {
      const task = entry.data as Task;
      if (tasks.some((t) => t.id === task.id)) continue;
      const listId = data.lists.some((l) => l.id === task.listId) ? task.listId : 'inbox';
      tasks = [...tasks, { ...task, listId, completed: false, completedAt: undefined, wontDo: false, wontDoAt: undefined }];
    } else {
      const diary = entry.data as DiaryEntry;
      if (diaries.some((d) => d.id === diary.id)) continue;
      diaries = [diary, ...diaries];
    }
  }
  return {
    ...data,
    tasks,
    diaries,
    trash: pruneTrash(data.trash, now).filter((t) => !ids.has(t.id)),
  };
}

/** Restore one Trash entry by its id. */
export function restoreTrashById(data: AppData, trashId: string, now = Date.now()): AppData {
  const trash = pruneTrash(data.trash, now);
  const entry = trash.find((t) => t.id === trashId);
  if (!entry) return { ...data, trash };
  return restoreTrashEntries({ ...data, trash }, [entry], now);
}

/** Number of trashed tasks and diary entries, for labels. */
export function trashCounts(trash: TrashItem[] | undefined, now = Date.now()): { tasks: number; diaries: number } {
  const list = pruneTrash(trash, now);
  return {
    tasks: list.filter((t) => t.kind === 'task').length,
    diaries: list.filter((t) => t.kind === 'diary').length,
  };
}
