import { useEffect, useState } from 'react';
import { Ban, CalendarClock, Check, Clock, Copy, Flag, List as ListIcon, Play, RotateCcw, SkipForward, Timer, Trash2, X } from 'lucide-react';
import { setTimerTask, startTimer, switchTimerMode, type TimerDurations } from '../lib/timer';
import type { Priority, Task } from '../types';
import { addDaysKey, dateKey, prettyDay } from '../lib/date';
import { useStore } from '../lib/store';
import { buildTaskTimePatch, PRIORITY_COLOR, PRIORITY_LABEL, repeatDaysSummary, repeatOccurrenceOn } from '../lib/tasks';
import { useUi } from '../lib/ui';
import { ListGlyph } from './ListIcon';

const PRIORITIES: Priority[] = ['none', 'low', 'medium', 'high'];

/**
 * Quick actions for a task, opened by long-pressing a task row (or right click).
 * It can complete, change the start and end time, move the task to another list,
 * change priority, duplicate, mark won't do or delete the task.
 */
export function TaskActionsSheet({ task, occurrenceDate, onClose }: { task: Task; occurrenceDate?: string; onClose: () => void }) {
  const { data, addTask, updateTask, toggleTask, toggleTaskOccurrence, skipRepeatOccurrence, deleteTask, deleteTaskScoped, duplicateTask, markTaskWontDo, notify } = useStore();
  const { openTask, navigate } = useUi();
  const [panel, setPanel] = useState<'root' | 'time' | 'list' | 'copy' | 'delete'>('root');
  const occDate = occurrenceDate ?? task.dueDate;
  const occIndex = task.repeat !== 'none' && occDate ? repeatOccurrenceOn(task, occDate)?.index ?? task.repeatIndex : task.repeatIndex;
  const [copyDate, setCopyDate] = useState(addDaysKey(dateKey(), 1));

  const initialStartDate = task.startDate ?? task.dueDate ?? dateKey();
  const initialStartTime = task.startTime ?? task.dueTime ?? '';
  const initialEndDate = task.endDate ?? task.dueDate ?? initialStartDate;
  const initialEndTime = task.endTime ?? '';
  const [startDate, setStartDate] = useState(initialStartDate);
  const [startTime, setStartTime] = useState(initialStartTime);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [endTime, setEndTime] = useState(initialEndTime);
  const [onlyThisTime, setOnlyThisTime] = useState(false);
  const repeats = task.repeat !== 'none';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const saveTime = () => {
    const sDate = startDate || endDate;
    const eDate = endDate || startDate;
    if (sDate && eDate && eDate < sDate) {
      notify('The end date cannot be before the start date.', 'warning');
      return;
    }
    if (sDate && eDate && sDate === eDate && startTime && endTime && endTime < startTime) {
      notify('The end time cannot be before the start time.', 'warning');
      return;
    }
    const patch = buildTaskTimePatch({ startDate: startDate || undefined, startTime: startTime || undefined, endDate: endDate || undefined, endTime: endTime || undefined });
    if (repeats) {
      // “Only this time” keeps the usual repeat schedule for the next task.
      patch.repeatAnchorDate = onlyThisTime ? (task.repeatAnchorDate ?? task.dueDate ?? dateKey()) : undefined;
    }
    updateTask(task.id, patch);
    notify(repeats && onlyThisTime ? 'Moved only this time. The repeat stays the same.' : 'Time updated', 'success');
    onClose();
  };

  const clearTime = () => {
    updateTask(task.id, { ...buildTaskTimePatch({}), ...(repeats ? { repeatAnchorDate: undefined } : {}) });
    notify('Time cleared');
    onClose();
  };

  const moveToList = (listId: string) => {
    if (listId === task.listId) {
      onClose();
      return;
    }
    const target = data.lists.find((l) => l.id === listId);
    updateTask(task.id, { listId });
    notify(`Moved to ${target?.name ?? 'another list'}`, 'success');
    onClose();
  };

  const nextPriority = PRIORITIES[(PRIORITIES.indexOf(task.priority) + 1) % PRIORITIES.length];

  const startTiming = (kind: 'focus' | 'stopwatch') => {
    const durations: TimerDurations = {
      focus: Math.max(1, data.settings.focusMinutes) * 60,
      short: Math.max(1, data.settings.shortBreak) * 60,
      long: Math.max(1, data.settings.longBreak) * 60,
    };
    switchTimerMode(kind, durations);
    setTimerTask(task.id);
    startTimer(durations);
    notify(kind === 'focus' ? 'Pomodoro started for this task' : 'Flow time started for this task', 'success');
    onClose();
    navigate({ kind: 'focus' });
  };

  const sheet = (
    <div className="task-sheet" role="dialog" aria-label={`Quick actions for ${task.title}`}>
        <div className="task-sheet-head">
          <div>
            <span className="task-sheet-kicker">{panel === 'time' ? 'Change time' : panel === 'list' ? 'Move to list' : panel === 'copy' ? 'Copy to another day' : panel === 'delete' ? 'Delete repeating task' : 'Quick actions'}</span>
            <strong>{task.title}</strong>
          </div>
          <button className="icon-btn" onClick={panel === 'root' ? onClose : () => setPanel('root')} aria-label={panel === 'root' ? 'Close quick actions' : 'Back to quick actions'}>
            {panel === 'root' ? <X size={17} /> : <RotateCcw size={15} />}
          </button>
        </div>

        {panel === 'root' && (
          <div className="task-sheet-grid">
            <button
              className="task-sheet-action"
              onClick={() => {
                if (!task.wontDo) {
                  if (repeats && occurrenceDate && occDate && occDate !== task.dueDate) toggleTaskOccurrence(task.id, occDate, occIndex);
                  else toggleTask(task.id);
                }
                onClose();
              }}
            >
              <Check size={17} />
              <span>{task.completed ? 'Reopen task' : 'Mark as done'}</span>
            </button>
            <button className="task-sheet-action" onClick={() => startTiming('focus')}>
              <Timer size={17} />
              <span>Start pomodoro</span>
            </button>
            <button className="task-sheet-action" onClick={() => startTiming('stopwatch')}>
              <Play size={17} />
              <span>Start flow time</span>
            </button>
            <button className="task-sheet-action" onClick={() => setPanel('time')}>
              <Clock size={17} />
              <span>Change time</span>
            </button>
            {repeats && !task.completed && (
              <button
                className="task-sheet-action"
                onClick={() => {
                  skipRepeatOccurrence(task.id);
                  onClose();
                }}
              >
                <SkipForward size={17} />
                <span>Skip this time</span>
              </button>
            )}
            <button className="task-sheet-action" onClick={() => setPanel('list')}>
              <ListIcon size={17} />
              <span>Move to list</span>
            </button>
            <button
              className="task-sheet-action"
              onClick={() => {
                updateTask(task.id, { priority: nextPriority });
                notify(`Priority: ${PRIORITY_LABEL[nextPriority]}`, 'success');
                onClose();
              }}
            >
              <Flag size={17} style={{ color: PRIORITY_COLOR[task.priority] }} />
              <span>Priority: {PRIORITY_LABEL[task.priority]}</span>
            </button>
            <button
              className="task-sheet-action"
              onClick={() => setPanel('copy')}
            >
              <Copy size={17} />
              <span>Copy to another day</span>
            </button>
            <button
              className="task-sheet-action"
              onClick={() => {
                duplicateTask(task.id);
                onClose();
              }}
            >
              <Copy size={17} />
              <span>Duplicate</span>
            </button>
            <button
              className="task-sheet-action"
              onClick={() => {
                if (task.wontDo) {
                  updateTask(task.id, { wontDo: false, wontDoAt: undefined });
                  notify('Moved back to active tasks');
                } else {
                  markTaskWontDo(task.id);
                }
                onClose();
              }}
            >
              <Ban size={17} />
              <span>{task.wontDo ? 'Not “won’t do”' : "Won't do"}</span>
            </button>
            <button
              className="task-sheet-action"
              onClick={() => {
                onClose();
                openTask(task.id);
              }}
            >
              <CalendarClock size={17} />
              <span>Open details</span>
            </button>
            <button
              className="task-sheet-action is-danger"
              onClick={() => {
                if (repeats && occDate) {
                  setPanel('delete');
                  return;
                }
                if (window.confirm(`Delete “${task.title}”? This cannot be undone.`)) {
                  deleteTask(task.id);
                  onClose();
                }
              }}
            >
              <Trash2 size={17} />
              <span>Delete task</span>
            </button>
          </div>
        )}

        {panel === 'delete' && (
          <div className="task-sheet-panel">
            <p className="task-sheet-hint">“{task.title}” repeats. Choose which days to delete.</p>
            <div className="repeat-delete-choices">
              <button type="button" className="btn btn-soft" onClick={() => { deleteTaskScoped(task.id, 'one', occDate ?? task.dueDate); onClose(); }}>
                <strong>Just this day</strong>
                <em>{occDate ? prettyDay(occDate) : 'This day'} only</em>
              </button>
              <button type="button" className="btn btn-soft" onClick={() => { deleteTaskScoped(task.id, 'future', occDate ?? task.dueDate); onClose(); }}>
                <strong>This and future days</strong>
                <em>{occDate ? `From ${prettyDay(occDate)} onward` : 'From this day onward'}</em>
              </button>
              <button type="button" className="btn btn-danger" onClick={() => { deleteTaskScoped(task.id, 'series', occDate ?? task.dueDate); onClose(); }}>
                <strong>Whole series</strong>
                <em>Every repeat day</em>
              </button>
            </div>
          </div>
        )}

        {panel === 'time' && (
          <div className="task-sheet-panel">
            <div className="task-sheet-time-grid">
              <label className="form-field">
                <span>Starts date</span>
                <input type="date" className="field" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </label>
              <label className="form-field">
                <span>Starts time</span>
                <input type="time" className="field" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </label>
              <label className="form-field">
                <span>Ends date</span>
                <input type="date" className="field" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </label>
              <label className="form-field">
                <span>Ends time</span>
                <input type="time" className="field" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </label>
            </div>
            <p className="task-sheet-hint">Leave the end empty for a single moment. Reminders use the end time when set.</p>
            {repeats && (
              <label className="task-sheet-check">
                <input type="checkbox" checked={onlyThisTime} onChange={(e) => setOnlyThisTime(e.target.checked)} />
                <span>
                  <strong>Only this time</strong>
                  <em>{repeatDaysSummary(task.repeat, task.repeatEvery, task.repeatDays)} — the next task keeps the usual date.</em>
                </span>
              </label>
            )}
            <div className="task-sheet-buttons">
              <button className="btn btn-ghost btn-sm" onClick={clearTime}>Clear time</button>
              <button className="btn btn-primary btn-sm" onClick={saveTime}><Check size={14} /> Save time</button>
            </div>
          </div>
        )}

        {panel === 'copy' && (
          <div className="task-sheet-panel">
            <div className="task-sheet-time-grid">
              <label className="form-field">
                <span>Copy to date</span>
                <input type="date" className="field" value={copyDate} onChange={(e) => setCopyDate(e.target.value)} />
              </label>
            </div>
            <p className="task-sheet-hint">Tempo creates a new copy on this date. The original task and its results stay the same.</p>
            <div className="task-sheet-buttons">
              <button className="btn btn-ghost btn-sm" onClick={() => setPanel('root')}>Back</button>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (!copyDate) return;
                  addTask({
                    title: task.title,
                    notes: task.notes,
                    listId: task.listId,
                    dueDate: copyDate,
                    dueTime: task.dueTime,
                    startDate: task.startDate ? copyDate : undefined,
                    startTime: task.startTime,
                    endDate: task.endDate ? copyDate : undefined,
                    endTime: task.endTime,
                    durationMin: task.durationMin,
                    priority: task.priority,
                    tags: [...task.tags],
                    subtasks: task.subtasks.map((s) => ({ ...s, id: `${s.id}-copy-${Date.now()}`, done: false })),
                    reminders: [...task.reminders],
                    repeat: task.repeat,
                    repeatEvery: task.repeatEvery,
                    repeatDays: task.repeatDays ? [...task.repeatDays] : undefined,
                    repeatUntil: task.repeatUntil,
                    repeatCount: task.repeatCount,
                    repeatIndex: 1,
                    constantReminder: task.constantReminder,
                  }, true);
                  notify(`Copied “${task.title}” to ${prettyDay(copyDate)}`, 'success');
                  onClose();
                }}
              >
                <Check size={14} /> Copy task
              </button>
            </div>
          </div>
        )}

        {panel === 'list' && (
          <div className="task-sheet-list">
            {data.lists.map((list) => (
              <button
                key={list.id}
                className={`task-sheet-list-item ${list.id === task.listId ? 'is-current' : ''}`}
                onClick={() => moveToList(list.id)}
              >
                <span className="task-sheet-list-icon" style={{ background: `${list.color}1c`, color: list.color }}>
                  <ListGlyph name={list.icon} size={15} />
                </span>
                <span>{list.name}</span>
                {list.id === task.listId && <em>Current</em>}
              </button>
            ))}
          </div>
        )}
      </div>
  );

  return sheet;
}
