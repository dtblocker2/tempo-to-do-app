import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Priority, Task } from '../types';
import { addDaysKey, dateKey, prettyDay, prettyTime } from '../lib/date';
import { parseTaskInputs } from '../lib/nlp';
import { checkMoveCommand, movePatch } from '../lib/quickAdd';
import { useStore } from '../lib/store';
import { dueBucket, PRIORITY_COLOR } from '../lib/tasks';
import { useUi } from '../lib/ui';
import { ListGlyph } from '../components/ListIcon';
import { TaskRow } from '../components/TaskRow';
import { ViewMenu } from '../components/ViewMenu';

type GroupBy = 'priority' | 'list' | 'due';

interface Column {
  id: string;
  title: string;
  color: string;
  hint: string;
}

export function BoardView({ tasks }: { tasks: Task[] }) {
  const { data, addTask, updateTask, notify } = useStore();
  const { openModal } = useUi();
  const [groupBy, setGroupBy] = useState<GroupBy>('priority');
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [addingCol, setAddingCol] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const today = dateKey();

  const allCompleted = tasks.length > 0 && tasks.every((t) => t.completed);
  const displayTasks = allCompleted ? tasks : tasks.filter((t) => !t.completed);

  const columns = useMemo<Column[]>(() => {
    if (groupBy === 'priority') {
      return [
        { id: 'high', title: 'High priority', color: PRIORITY_COLOR.high, hint: 'Needs attention first' },
        { id: 'medium', title: 'Medium priority', color: PRIORITY_COLOR.medium, hint: 'Important, not urgent' },
        { id: 'low', title: 'Low priority', color: PRIORITY_COLOR.low, hint: 'When there is room' },
        { id: 'none', title: 'No priority', color: PRIORITY_COLOR.none, hint: 'Unplanned and flexible' },
      ];
    }
    if (groupBy === 'list') {
      return data.lists.map((l) => ({ id: l.id, title: l.name, color: l.color, hint: l.description || 'A place for related tasks' }));
    }
    return [
      { id: 'overdue', title: 'Overdue', color: '#e5534b', hint: 'Past their due date' },
      { id: 'today', title: 'Today', color: '#4f6ef7', hint: 'On your plate for today' },
      { id: 'upcoming', title: 'Upcoming', color: '#0e9f76', hint: 'Planned for later' },
      { id: 'someday', title: 'No date', color: '#8b93a7', hint: 'Someday, maybe' },
    ];
  }, [groupBy, data.lists]);

  const colForTask = (task: Task): string => {
    if (groupBy === 'priority') return task.priority;
    if (groupBy === 'list') return task.listId;
    return dueBucket(task, today);
  };

  const patchForDrop = (colId: string, task: Task): Partial<Task> => {
    if (groupBy === 'priority') return { priority: colId as Priority };
    if (groupBy === 'list') return { listId: colId };
    if (colId === 'overdue') return { dueDate: addDaysKey(today, -1) };
    if (colId === 'today') return { dueDate: today };
    if (colId === 'upcoming') return { dueDate: addDaysKey(today, 3) };
    return { dueDate: undefined, dueTime: undefined, startDate: undefined, endDate: undefined, reminders: [], location: null, constantReminder: false };
  };

  const handleDrop = (colId: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const task = data.tasks.find((t) => t.id === id);
    if (!task) return;
    if (colForTask(task) === colId) return;
    updateTask(task.id, patchForDrop(colId, task));
    const col = columns.find((c) => c.id === colId);
    notify(`Moved to ${col?.title ?? 'new column'}`, 'success');
  };

  const handleAdd = (col: Column) => {
    if (!newTitle.trim()) return;
    const nowDate = new Date();
    const move = checkMoveCommand(newTitle, data, nowDate);
    if (move) {
      if (move.status === 'missing') {
        notify(`No active task matches “${move.query}”.`, 'warning');
        return;
      }
      updateTask(move.task.id, movePatch(move.move));
      notify(`Moved “${move.task.title}” to ${move.move.dueDate ? prettyDay(move.move.dueDate) : 'a new date'}${move.move.dueTime ? `, ${prettyTime(move.move.dueTime)}` : ''}`, 'success');
      setNewTitle('');
      setAddingCol(null);
      return;
    }
    parseTaskInputs(newTitle, data.lists, nowDate).forEach((parsed) => {
      const extras: Partial<Task> = {};
      if (groupBy === 'priority' && parsed.priority === 'none') extras.priority = col.id as Priority;
      if (groupBy === 'list' && !parsed.listId) extras.listId = col.id;
      if (groupBy === 'due' && !parsed.dueDate) {
        if (col.id === 'overdue') extras.dueDate = addDaysKey(today, -1);
        else if (col.id === 'today') extras.dueDate = today;
        else if (col.id === 'upcoming') extras.dueDate = addDaysKey(today, 3);
      }
      addTask({
        title: parsed.title,
        listId: parsed.listId ?? (groupBy === 'list' ? col.id : 'inbox'),
        dueDate: parsed.dueDate,
        dueTime: parsed.dueTime,
        priority: parsed.priority,
        tags: parsed.tags,
        repeat: parsed.repeat,
        durationMin: parsed.durationMin,
        ...extras,
      });
    });
    setNewTitle('');
    setAddingCol(null);
  };

  return (
    <div className="board-wrap">
      <div className="board-bar">
        <div className="board-groupby">
          <span>Group by</span>
          <ViewMenu
            label="Group"
            value={groupBy}
            onChange={(v) => setGroupBy(v)}
            ariaLabel="Group board by"
            groups={[
              {
                label: 'Group cards by',
                options: [
                  { value: 'priority', label: 'Priority', hint: 'High, medium, low, none' },
                  { value: 'list', label: 'List', hint: 'One column per list' },
                  { value: 'due', label: 'Due date', hint: 'Overdue, today, upcoming, no date' },
                ],
              },
            ]}
          />
        </div>
      </div>

      <div className="board-scroll">
        <div className="board-columns">
          {columns.map((col) => {
            const colTasks = displayTasks.filter((t) => colForTask(t) === col.id);
            const openCount = colTasks.filter((t) => !t.completed).length;
            return (
              <div
                key={col.id}
                className={`board-column ${dragOver === col.id ? 'is-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDragOver(col.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null);
                }}
                onDrop={(e) => handleDrop(col.id, e)}
              >
                <div className="board-col-head">
                  <span className="board-col-dot" style={{ background: col.color }} />
                  <h3>{col.title}</h3>
                  <span className="board-col-count">{allCompleted ? colTasks.length : openCount}</span>
                </div>
                <p className="board-col-hint">{col.hint}</p>

                <div className="board-col-body">
                  {colTasks.length === 0 && (
                    <div className="board-empty">
                      <span>No tasks yet</span>
                      <em>Drop one here or add below</em>
                    </div>
                  )}
                  {colTasks.map((task) => (
                    <div
                      key={task.id}
                      className="board-card-wrap"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                    >
                      <TaskRow task={task} showList={groupBy !== 'list'} draggable className="board-card" />
                    </div>
                  ))}
                </div>

                {!allCompleted && (
                  addingCol === col.id ? (
                    <div className="board-add-form">
                      <input
                        autoFocus
                        className="field"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAdd(col);
                          if (e.key === 'Escape') { setAddingCol(null); setNewTitle(''); }
                        }}
                        placeholder="Task title… dates and #tags work too"
                        aria-label={`Add task to ${col.title}`}
                      />
                      <div className="board-add-actions">
                        <button className="btn btn-primary btn-sm" onClick={() => handleAdd(col)} disabled={!newTitle.trim()}>Add task</button>
                        <button className="icon-btn" onClick={() => { setAddingCol(null); setNewTitle(''); }} aria-label="Cancel add"><X size={15} /></button>
                      </div>
                    </div>
                  ) : (
                    <button className="board-add-btn" onClick={() => { setAddingCol(col.id); setNewTitle(''); }}>
                      <Plus size={15} /> Add task
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
