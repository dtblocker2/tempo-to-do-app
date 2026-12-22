import type { AppData, Task } from '../types';
import { parseMoveCommand, type ParsedMoveCommand } from './nlp';

/**
 * Quick-add helpers shared by every task composer: a "move gym to 6pm"
 * command, and one sentence that holds more than one task.
 */

/** Find the active task that a move command points at. Exact title first, then a partial match. */
export function findTaskForMove(tasks: Task[], query: string): Task | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const active = tasks.filter((t) => !t.completed && !t.wontDo);
  return active.find((t) => t.title.trim().toLowerCase() === q)
    ?? active.find((t) => t.title.toLowerCase().includes(q));
}

export type MoveCheck =
  | { status: 'ok'; move: ParsedMoveCommand; task: Task }
  | { status: 'missing'; query: string }
  | null;

/** Check a quick-add sentence for a reschedule command. null means it is a normal task. */
export function checkMoveCommand(raw: string, data: AppData, now = new Date()): MoveCheck {
  const move = parseMoveCommand(raw, data.lists, now);
  if (!move) return null;
  const task = findTaskForMove(data.tasks, move.query);
  if (!task) return { status: 'missing', query: move.query };
  return { status: 'ok', move, task };
}

/** The task patch for a move command. Keeps the old time when only a new date is given. */
export function movePatch(move: ParsedMoveCommand): Partial<Task> {
  const patch: Partial<Task> = {};
  if (move.dueDate) patch.dueDate = move.dueDate;
  if (move.dueTime) patch.dueTime = move.dueTime;
  if (move.durationMin !== undefined) patch.durationMin = move.durationMin;
  return patch;
}
