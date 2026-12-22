import { useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Ban,
  Bell,
  CalendarClock,
  Check,
  CheckSquare2,
  Flag,
  MapPin,
  MessageSquare,
  Paperclip,
  Repeat2,
  StickyNote,
} from 'lucide-react';
import type { Priority, Task } from '../types';
import { shortDate } from '../lib/date';
import { useStore } from '../lib/store';
import { isOverdue, PRIORITY_COLOR, PRIORITY_LABEL, repeatDaysSummary, subtaskProgress, taskTimeLabel } from '../lib/tasks';
import { useUi } from '../lib/ui';
import { AvatarStack } from './Avatar';
import { ListGlyph } from './ListIcon';
import { TaskActionsSheet } from './TaskActionsSheet';

interface TaskRowProps {
  task: Task;
  showList?: boolean;
  occurrenceDate?: string;
  occurrenceIndex?: number;
  draggable?: boolean;
  onDragStart?: (e: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: (e: DragEvent<HTMLDivElement>) => void;
  onDragOver?: (e: DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: DragEvent<HTMLDivElement>) => void;
  className?: string;
  /** Show a selection box instead of opening the task. */
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}

const NEXT_PRIORITY: Record<Priority, Priority> = { none: 'low', low: 'medium', medium: 'high', high: 'none' };

export function TaskRow({ task, showList = true, occurrenceDate, occurrenceIndex, draggable = false, onDragStart, onDragEnd, onDragOver, onDrop, className = '', selectable = false, selected = false, onToggleSelect }: TaskRowProps) {
  const { data, toggleTask, toggleTaskOccurrence, updateTask, markTaskWontDo } = useStore();
  const { openTask } = useUi();
  const list = data.lists.find((l) => l.id === task.listId);
  const overdue = isOverdue(task);
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;
  const progress = subtaskProgress(task);
  const timeLabel = taskTimeLabel(task);
  const repeatLabel = task.repeat !== 'none' ? repeatDaysSummary(task.repeat, task.repeatEvery, task.repeatDays) : '';
  const repeatLimitLabel = [
    repeatLabel,
    task.repeatUntil ? `until ${shortDate(task.repeatUntil)}` : '',
    task.repeatCount ? `${task.repeatIndex ?? 1} of ${task.repeatCount} times` : '',
  ].filter(Boolean).join(' · ');

  // Long press (touch or mouse) or right click opens the quick actions sheet.
  const [sheetOpen, setSheetOpen] = useState(false);
  const pressTimer = useRef<number | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const longPressed = useRef(false);

  const clearPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
    pressOrigin.current = null;
  };

  const startPress = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    clearPress();
    longPressed.current = false;
    pressOrigin.current = { x: e.clientX, y: e.clientY };
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      longPressed.current = true;
      setSheetOpen(true);
    }, 480);
  };

  const movePress = (e: ReactPointerEvent<HTMLDivElement>) => {
    const origin = pressOrigin.current;
    if (!origin) return;
    if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 14) clearPress();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openTask(task.id, occurrenceDate ?? null);
    }
  };

  return (
              <div
      className={`task-row ${task.completed ? 'is-completed' : ''} ${task.wontDo ? 'is-wontdo' : ''} ${selectable ? 'is-selecting' : ''} ${selected ? 'is-selected' : ''} ${className}`}
      style={{ borderLeft: `3px solid ${list?.color ?? '#64748b'}` }}
      role="button"
      tabIndex={0}
      onClick={(e) => {
        if (longPressed.current) {
          longPressed.current = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (selectable) {
          e.preventDefault();
          e.stopPropagation();
          onToggleSelect?.(task.id);
          return;
        }
        openTask(task.id, occurrenceDate ?? null);
      }}
      onKeyDown={onKeyDown}
      onPointerDown={startPress}
      onPointerMove={movePress}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={clearPress}
      onContextMenu={(e) => {
        e.preventDefault();
        clearPress();
        setSheetOpen(true);
      }}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {sheetOpen && !selectable && <TaskActionsSheet task={task} occurrenceDate={occurrenceDate} onClose={() => setSheetOpen(false)} />}
      {selectable && (
        <button
          type="button"
          className={`task-select-box ${selected ? 'is-selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); onToggleSelect?.(task.id); }}
          aria-label={selected ? `Unselect “${task.title}”` : `Select “${task.title}”`}
          aria-pressed={selected}
        >
          {selected && <Check size={13} strokeWidth={3.2} />}
        </button>
      )}
      <button
        className={`task-check ${task.completed ? 'is-checked' : ''} ${task.wontDo ? 'is-wontdo' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          if (task.wontDo) return;
          if (occurrenceDate) toggleTaskOccurrence(task.id, occurrenceDate, occurrenceIndex);
          else toggleTask(task.id);
        }}
        aria-label={task.completed ? `Mark “${task.title}” as active` : `Complete “${task.title}”`}
        aria-pressed={task.completed}
      >
        {task.completed && <Check size={14} strokeWidth={3.2} />}
      </button>

      <div className="task-body">
        <div className="task-title-line">
          <span className="task-title">{task.title}</span>
          {task.priority !== 'none' && !task.completed && (
            <span className="prio-dot" style={{ background: PRIORITY_COLOR[task.priority] }} title={`${PRIORITY_LABEL[task.priority]} priority`} />
          )}
        </div>
        <div className="task-meta">
          {task.dueDate && (
            <span className={`meta-chip meta-date ${overdue ? 'is-overdue' : ''}`}>
              <CalendarClock size={13} />
              {shortDate(task.dueDate)}
              {timeLabel ? `, ${timeLabel}` : ''}
            </span>
          )}
          {showList && list && (
            <span className="meta-chip meta-list">
              <span className="meta-list-icon" style={{ color: list.color }}><ListGlyph name={list.icon} size={12} /></span>
              {list.name}
            </span>
          )}
          {task.tags.map((tag) => (
            <span key={tag} className="meta-tag">#{tag}</span>
          ))}
          {task.subtasks.length > 0 && (
            <span className="meta-icon" title={`${doneSubtasks} of ${task.subtasks.length} subtasks`}>
              <CheckSquare2 size={13} />
              {task.completed ? `${task.subtasks.length}/${task.subtasks.length}` : `${doneSubtasks}/${task.subtasks.length}`}
            </span>
          )}
          {task.notes.trim() && (
            <span className="meta-icon" title="Has notes"><StickyNote size={13} /></span>
          )}
          {task.repeat !== 'none' && (
            <span className="meta-chip meta-repeat" title={repeatLimitLabel || 'Repeating task'}>
              <Repeat2 size={13} />
              {repeatLabel}
              {task.repeatCount ? ` (${task.repeatIndex ?? 1}/${task.repeatCount})` : ''}
            </span>
          )}
          {task.reminders.length > 0 && !task.completed && (
            <span className="meta-icon" title="Reminder set"><Bell size={13} /></span>
          )}
          {task.location && !task.completed && (
            <span className="meta-icon" title={`Remind me near ${task.location.label}`}><MapPin size={13} /></span>
          )}
          {task.attachments.length > 0 && (
            <span className="meta-icon" title="Has attachments"><Paperclip size={13} /></span>
          )}
          {task.comments.length > 0 && (
            <span className="meta-icon" title="Has comments"><MessageSquare size={13} /></span>
          )}
          {task.completed && task.completedAt && (
            <span className="meta-done">Completed {shortDate(task.completedAt.slice(0, 10))}</span>
          )}
        </div>
      </div>

      <div className="task-side">
        {progress > 0 && !task.completed && task.subtasks.length > 0 && (
          <span className="mini-progress" title={`${progress}% of subtasks done`}>
            <span style={{ width: `${progress}%` }} />
          </span>
        )}
        <AvatarStack ids={task.assignees} people={data.collaborators} size={23} max={3} />
        {!task.completed && !task.wontDo && (
          <button
            className="wontdo-btn"
            onClick={(e) => {
              e.stopPropagation();
              markTaskWontDo(task.id);
            }}
            title="Mark as won't do"
            aria-label={`Mark “${task.title}” as won't do`}
          >
            <Ban size={14} />
          </button>
        )}
        {!task.completed && (
          <button
            className={`flag-btn ${task.priority !== 'none' ? 'is-set' : ''}`}
            style={{ color: PRIORITY_COLOR[task.priority] }}
            onClick={(e) => {
              e.stopPropagation();
              updateTask(task.id, { priority: NEXT_PRIORITY[task.priority] });
            }}
            title={`${PRIORITY_LABEL[task.priority]} priority. Click to change.`}
            aria-label={`Change priority. Current: ${PRIORITY_LABEL[task.priority]}`}
          >
            <Flag size={15} fill={task.priority !== 'none' ? PRIORITY_COLOR[task.priority] : 'none'} />
          </button>
        )}
      </div>
    </div>
  );
}
