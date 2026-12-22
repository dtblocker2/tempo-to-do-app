import type { FocusSession, Task, TaskList } from '../types';

/** A chore list holds optional tasks. Its completions and focus time stay out of statistics. */
export const isChoreList = (list: TaskList | undefined | null): boolean => !!list?.chore;

export function choreListIdSet(lists: TaskList[]): Set<string> {
  const ids = new Set<string>();
  for (const list of lists) {
    if (list.chore) ids.add(list.id);
  }
  return ids;
}

export function choreTaskIdSet(lists: TaskList[], tasks: Task[]): Set<string> {
  const listIds = choreListIdSet(lists);
  const ids = new Set<string>();
  for (const task of tasks) {
    if (listIds.has(task.listId)) ids.add(task.id);
  }
  return ids;
}

export const isChoreTask = (task: Task, lists: TaskList[]): boolean =>
  lists.some((list) => list.id === task.listId && !!list.chore);

/** Focus time linked to a chore task is recorded, but left out of statistics. */
export const isChoreSession = (session: FocusSession, choreTaskIds: Set<string>): boolean =>
  !!session.taskId && choreTaskIds.has(session.taskId);
