import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Repeat2,
  SkipForward,
} from 'lucide-react';
import { addDaysKey, dateKey, daysBetween, prettyDay, shortDate } from '../lib/date';
import { useStore } from '../lib/store';
import { choreTaskIdSet } from '../lib/chores';
import { Modal } from './Modal';

/**
 * Daily review: look at the tasks that are still open for today and decide
 * whether to move, skip or drop each one. Repeat tasks move or skip only one
 * day, so the rest of the series stays the same.
 */
export function DailyReviewModal({ onClose }: { onClose: () => void }) {
  const { data, updateTask, updateTaskScoped, skipRepeatOccurrence, markTaskWontDo, notify } = useStore();
  const today = dateKey();
  const tomorrow = addDaysKey(today, 1);
  const nextWeek = addDaysKey(today, 7);
  const [dates, setDates] = useState<Record<string, string>>({});

  const listMap = useMemo(() => new Map(data.lists.map((l) => [l.id, l])), [data.lists]);

  const openTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => !t.completed && !t.wontDo && !!t.dueDate && t.dueDate <= today)
        .sort((a, b) => {
          const ao = a.dueDate! < today ? 0 : 1;
          const bo = b.dueDate! < today ? 0 : 1;
          if (ao !== bo) return ao - bo;
          return (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') || a.order - b.order;
        }),
    [data.tasks, today],
  );

  const choreIds = useMemo(() => choreTaskIdSet(data.lists, data.tasks), [data.lists, data.tasks]);
  const doneToday = useMemo(
    () => data.tasks.filter((t) => !choreIds.has(t.id) && t.completed && t.completedAt && dateKey(new Date(t.completedAt)) === today).length,
    [data.tasks, choreIds, today],
  );

  const moveTask = (taskId: string, date: string) => {
    const task = data.tasks.find((t) => t.id === taskId);
    if (!task || !date) return;
    if (task.repeat !== 'none' && task.dueDate) {
      // Move only today's occurrence. The rest of the series keeps its schedule.
      const newId = updateTaskScoped(task.id, { dueDate: date }, 'one', task.dueDate);
      if (newId) notify(`Moved “${task.title}” to ${prettyDay(date)}`, 'success');
      return;
    }
    const diff = task.dueDate ? daysBetween(task.dueDate, date) : 0;
    updateTask(task.id, {
      dueDate: date,
      ...(task.startDate ? { startDate: addDaysKey(task.startDate, diff) } : {}),
      ...(task.endDate ? { endDate: addDaysKey(task.endDate, diff) } : {}),
    });
    notify(`Moved “${task.title}” to ${prettyDay(date)}`, 'success');
  };

  const skipTask = (taskId: string) => {
    const task = data.tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (task.repeat !== 'none') {
      skipRepeatOccurrence(task.id);
      return;
    }
    moveTask(task.id, tomorrow);
  };

  const dropTask = (taskId: string) => {
    markTaskWontDo(taskId);
  };

  return (
    <Modal
      title="Daily review"
      subtitle={`${prettyDay(today, { weekday: true })} · ${doneToday} done · ${openTasks.length} to review`}
      onClose={onClose}
      size="md"
    >
      <div className="daily-review">
        {openTasks.length === 0 ? (
          <div className="daily-review-empty">
            <CheckCircle2 size={26} />
            <strong>Review done</strong>
            <span>Nothing is left open for today. Enjoy the rest of your day.</span>
          </div>
        ) : (
          <ul className="daily-review-list">
            {openTasks.map((task) => {
              const list = listMap.get(task.listId);
              const overdue = !!task.dueDate && task.dueDate < today;
              const pickDate = dates[task.id] ?? tomorrow;
              return (
                <li key={task.id} className="daily-review-row">
                  <div className="daily-review-main">
                    <strong>{task.title}</strong>
                    <span>
                      <i className="daily-review-dot" style={{ background: list?.color ?? '#4f6ef7' }} />
                      {list?.name ?? 'Inbox'}
                      {overdue ? ` · Overdue from ${shortDate(task.dueDate!)}` : ' · Today'}
                      {task.dueTime ? ` · ${task.dueTime}` : ''}
                      {task.repeat !== 'none' && (
                        <>
                          {' '}
                          <em className="daily-review-repeat"><Repeat2 size={12} /> repeats</em>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="daily-review-actions">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => moveTask(task.id, tomorrow)}>
                      <ArrowRight size={14} /> Tomorrow
                    </button>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => moveTask(task.id, nextWeek)}>
                      <CalendarClock size={14} /> Next week
                    </button>
                    <span className="daily-review-pick">
                      <input
                        type="date"
                        className="field"
                        value={pickDate}
                        min={today}
                        onChange={(e) => setDates((prev) => ({ ...prev, [task.id]: e.target.value }))}
                        aria-label={`Move “${task.title}” to date`}
                      />
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveTask(task.id, pickDate)}>
                        Move
                      </button>
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => skipTask(task.id)}
                      title={task.repeat !== 'none' ? 'Skip this repeat day' : 'Move to tomorrow'}
                    >
                      <SkipForward size={14} /> Skip
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      onClick={() => dropTask(task.id)}
                      title="Mark as won't do"
                    >
                      <Ban size={14} /> Drop
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="daily-review-foot">
          <ClipboardCheck size={14} /> Move puts a task on a later day. Skip leaves today behind. Drop marks it as won't do.
        </p>
      </div>
    </Modal>
  );
}
