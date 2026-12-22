import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, Check, ChevronLeft, ChevronRight, GripVertical } from 'lucide-react';
import type { Task } from '../types';
import { addDaysKey, dateKey, daysBetween, parseKey, prettyDay } from '../lib/date';
import { repeatDaysSummary, repeatOccurrencesBetween } from '../lib/tasks';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { EmptyState } from '../components/EmptyState';
import { ListGlyph } from '../components/ListIcon';

const DAYS = 14;
const DAY_W = 62;
const LABEL_W = 236;

interface DragState {
  taskId: string;
  mode: 'move' | 'resize';
  startX: number;
  delta: number;
  origStart: string;
  origEnd: string;
  origDue?: string;
  origSpan: number;
}

interface TimelineBar {
  key: string;
  date?: string;
  index: number;
  start: string;
  end: string;
  primary: boolean;
  projected: boolean;
}

interface TimelineRow {
  task: Task;
  bars: TimelineBar[];
  sortStart: string;
}

const stripMarkdown = (text: string): string => text.replace(/[#>*`_$]/g, ' ').replace(/\s+/g, ' ').trim();

export function TimelineView({ tasks }: { tasks: Task[] }) {
  const { data, updateTask, toggleTask, toggleTaskOccurrence, notify } = useStore();
  const { openTask, openModal } = useUi();
  const today = dateKey();
  const [startKey, setStartKey] = useState(addDaysKey(today, -1));
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const justDragged = useRef(false);
  const longPressTimer = useRef<number | null>(null);
  const longPressFired = useRef(false);
  const longPressOrigin = useRef<{ x: number; y: number } | null>(null);
  const longPressCleanup = useRef<(() => void) | null>(null);

  const days = Array.from({ length: DAYS }, (_, i) => addDaysKey(startKey, i));
  const rangeEnd = addDaysKey(startKey, DAYS - 1);
  const todayIndex = days.indexOf(today);

  const allCompleted = tasks.length > 0 && tasks.every((t) => t.completed);
  const scheduled = useMemo<TimelineRow[]>(() => {
    const rows: TimelineRow[] = [];
    tasks
      .filter((t) => !t.wontDo && (allCompleted ? t.completed : !t.completed) && (t.dueDate || t.startDate))
      .forEach((t) => {
        const anchor = t.dueDate;
        if (t.repeat !== 'none' && anchor && !t.completed && !t.wontDo) {
          // Repeating tasks show a bar on every repeat date inside the visible range.
          const occurrences = repeatOccurrencesBetween(t, startKey, rangeEnd);
          const back = t.startDate && t.startDate < anchor ? daysBetween(t.startDate, anchor) : 0;
          const forward = t.endDate && t.endDate > anchor ? daysBetween(anchor, t.endDate) : 0;
          const bars: TimelineBar[] = occurrences.map((occ) => ({
            key: `${t.id}-${occ.date}-${occ.index}`,
            date: occ.date,
            index: occ.index,
            start: addDaysKey(occ.date, -back),
            end: addDaysKey(occ.date, forward),
            primary: occ.date === anchor,
            projected: occ.date !== anchor,
          }));
          rows.push({ task: t, bars, sortStart: occurrences[0]?.date ?? anchor });
          return;
        }
        const start = t.startDate ?? t.dueDate ?? t.startDate!;
        let end = t.endDate ?? t.dueDate ?? start;
        if (end < start) end = start;
        rows.push({
          task: t,
          bars: [{ key: t.id, date: t.dueDate, index: t.repeatIndex ?? 1, start, end, primary: true, projected: false }],
          sortStart: start,
        });
      });
    return rows.sort((a, b) => a.sortStart.localeCompare(b.sortStart) || a.task.order - b.task.order);
  }, [tasks, allCompleted, startKey, rangeEnd]);

  const startDrag = (e: React.PointerEvent, task: Task, start: string, end: string, mode: 'move' | 'resize') => {
    e.preventDefault();
    e.stopPropagation();
    const state: DragState = {
      taskId: task.id,
      mode,
      startX: e.clientX,
      delta: 0,
      origStart: start,
      origEnd: end,
      origDue: task.dueDate,
      origSpan: Math.max(0, daysBetween(start, end)),
    };
    dragRef.current = state;
    setDrag(state);

    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const raw = Math.round((ev.clientX - dragRef.current.startX) / DAY_W);
      const next = { ...dragRef.current, delta: raw };
      dragRef.current = next;
      setDrag(next);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d) return;
      justDragged.current = true;
      window.setTimeout(() => { justDragged.current = false; }, 80);
      if (d.delta === 0) return;

      if (d.mode === 'move') {
        const nextStart = addDaysKey(d.origStart, d.delta);
        const nextEnd = addDaysKey(d.origEnd, d.delta);
        const nextDue = d.origDue ? addDaysKey(d.origDue, d.delta) : nextEnd;
        updateTask(task.id, {
          startDate: task.startDate ? nextStart : undefined,
          endDate: task.endDate ? nextEnd : undefined,
          dueDate: d.origDue ? addDaysKey(d.origDue, d.delta) : undefined,
        });
        notify(`Moved “${task.title}” to ${prettyDay(nextDue)}`, 'success', () =>
          updateTask(task.id, {
            startDate: task.startDate ? d.origStart : undefined,
            endDate: task.endDate ? d.origEnd : undefined,
            dueDate: d.origDue,
          }),
        );
      } else {
        const nextEnd = addDaysKey(d.origStart, Math.max(0, d.origSpan + d.delta));
        updateTask(task.id, { endDate: nextEnd, dueDate: task.dueDate ? nextEnd : undefined });
        notify(`“${task.title}” now ends ${prettyDay(nextEnd)}`, 'success', () =>
          updateTask(task.id, {
            startDate: task.startDate,
            endDate: task.endDate ? d.origEnd : undefined,
            dueDate: task.dueDate,
          }),
        );
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  const clearLongPress = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    longPressOrigin.current = null;
    longPressCleanup.current?.();
    longPressCleanup.current = null;
  };

  const startLongPress = (e: React.PointerEvent, dayIndex: number) => {
    clearLongPress();
    longPressFired.current = false;
    const origin = { x: e.clientX, y: e.clientY };
    longPressOrigin.current = origin;
    const onMove = (ev: PointerEvent) => {
      if (!longPressOrigin.current) return;
      // A swipe scrolls the page. Only a still finger creates a task.
      if (Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) > 10) clearLongPress();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointercancel', clearLongPress, { passive: true });
    window.addEventListener('pointerup', clearLongPress, { passive: true });
    longPressCleanup.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointercancel', clearLongPress);
      window.removeEventListener('pointerup', clearLongPress);
    };
    longPressTimer.current = window.setTimeout(() => {
      longPressFired.current = true;
      longPressTimer.current = null;
      const key = days[Math.max(0, Math.min(DAYS - 1, dayIndex))];
      openModal({ type: 'quickAdd', defaults: { dueDate: key } });
    }, 520);
  };

  const shownRange = (bar: TimelineBar, state: DragState | null, taskId: string): readonly [string, string] => {
    if (state && state.taskId === taskId && bar.primary) {
      if (state.mode === 'move') return [addDaysKey(bar.start, state.delta), addDaysKey(bar.end, state.delta)] as const;
      return [bar.start, addDaysKey(bar.start, Math.max(0, state.origSpan + state.delta))] as const;
    }
    return [bar.start, bar.end] as const;
  };

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        window.clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
      longPressCleanup.current?.();
      longPressCleanup.current = null;
    };
  }, []);

  return (
    <div className="timeline-panel panel">
      <div className="timeline-toolbar">
        <div className="timeline-range">
          <CalendarRange size={16} />
          <strong>{prettyDay(startKey)} – {prettyDay(rangeEnd, { year: startKey.slice(0, 4) !== rangeEnd.slice(0, 4) })}</strong>
        </div>
        <div className="timeline-nav">
          <button className="btn btn-ghost btn-sm" onClick={() => setStartKey(addDaysKey(startKey, -7))}><ChevronLeft size={15} /> Earlier</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setStartKey(addDaysKey(today, -1))}>Today</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setStartKey(addDaysKey(startKey, 7))}>Later <ChevronRight size={15} /></button>
        </div>
      </div>

      {scheduled.length === 0 ? (
        <EmptyState title="Nothing on the timeline yet" />
      ) : (
        <>
          <div className="timeline-scroll">
            <div className="timeline-canvas" style={{ minWidth: LABEL_W + DAYS * DAY_W }}>
              <div className="timeline-head-row">
                <div className="timeline-label-cell timeline-head-cell">Task</div>
                <div className="timeline-days" style={{ width: DAYS * DAY_W }}>
                  {days.map((key) => {
                    const date = parseKey(key);
                    const isToday = key === today;
                    const weekend = date.getDay() === 0 || date.getDay() === 6;
                    return (
                      <div key={key} className={`timeline-day-head ${isToday ? 'is-today' : ''} ${weekend ? 'is-weekend' : ''}`} style={{ width: DAY_W }}>
                        <span>{new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date)}</span>
                        <strong>{date.getDate()}</strong>
                      </div>
                    );
                  })}
                </div>
              </div>

              {todayIndex >= 0 && (
                <div className="timeline-today-overlay" style={{ left: LABEL_W + todayIndex * DAY_W, width: DAY_W }} aria-hidden="true" />
              )}

              {scheduled.map(({ task, bars }) => {
                const list = data.lists.find((l) => l.id === task.listId);
                const color = list?.color ?? '#4f6ef7';
                const visibleBars = bars
                  .map((bar) => {
                    const [shownStart, shownEnd] = shownRange(bar, drag, task.id);
                    const from = Math.max(-1, daysBetween(startKey, shownStart));
                    const to = daysBetween(startKey, shownEnd);
                    return { bar, shownStart, shownEnd, from, to, visible: to >= 0 && from < DAYS };
                  })
                  .filter((item) => item.visible);

                if (visibleBars.length === 0) {
                  return (
                    <div key={task.id} className="timeline-row">
                      <button className="timeline-label-cell timeline-task-label" onClick={() => openTask(task.id)}>
                        <span className="tl-dot" style={{ background: list?.color }} />
                        <span className="tl-name">{task.title}</span>
                        <span className="tl-off">off view</span>
                      </button>
                      <div
                        className="timeline-track"
                        style={{ width: DAYS * DAY_W }}
                        onPointerDown={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const idx = Math.floor((e.clientX - rect.left) / DAY_W);
                          startLongPress(e, idx);
                        }}
                        onPointerUp={clearLongPress}
                        onPointerMove={clearLongPress}
                        onPointerCancel={clearLongPress}
                        onPointerLeave={clearLongPress}
                      />
                    </div>
                  );
                }

                return (
                  <div key={task.id} className="timeline-row">
                    <button className="timeline-label-cell timeline-task-label" onClick={() => openTask(task.id)} title={task.title}>
                      <span className="tl-dot" style={{ background: color }} />
                      <span className="tl-glyph" style={{ color }}><ListGlyph name={list?.icon ?? 'Folder'} size={13} /></span>
                      <span className="tl-name">{task.title}</span>
                    </button>
                    <div
                      className="timeline-track"
                      style={{ width: DAYS * DAY_W }}
                      onPointerDown={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const idx = Math.floor((e.clientX - rect.left) / DAY_W);
                        startLongPress(e, idx);
                      }}
                      onPointerUp={clearLongPress}
                      onPointerMove={clearLongPress}
                      onPointerCancel={clearLongPress}
                      onPointerLeave={clearLongPress}
                    >
                      {days.map((key) => (
                        <span key={key} className={`timeline-cell ${key === today ? 'is-today' : ''}`} style={{ width: DAY_W }} />
                      ))}
                      {visibleBars.map(({ bar, shownStart, shownEnd, from, to }) => {
                        const leftDays = Math.max(0, from);
                        const rightDays = Math.min(DAYS - 1, to);
                        const span = rightDays - leftDays + 1;
                        const width = Math.max(DAY_W - 8, span * DAY_W - 8);
                        const isDragging = drag?.taskId === task.id && bar.primary;
                        const notes = stripMarkdown(task.notes);
                        const shortBar = span <= 1;
                        const showDesc = span >= 3 && notes !== '';
                        const repeatLabel = task.repeat !== 'none' ? repeatDaysSummary(task.repeat, task.repeatEvery, task.repeatDays) : '';
                        const checkBar = () => {
                          if (bar.projected && bar.date) toggleTaskOccurrence(task.id, bar.date, bar.index);
                          else toggleTask(task.id);
                        };
                        return (
                          <div
                            key={bar.key}
                            className={`timeline-bar ${isDragging ? 'is-dragging' : ''} ${bar.projected ? 'is-projected' : ''}`}
                            style={{
                              left: leftDays * DAY_W + 4,
                              width,
                              background: `${color}24`,
                              border: `1.5px solid ${color}`,
                              borderLeft: `3px solid ${color}`,
                              boxShadow: isDragging ? `0 8px 22px ${color}33` : undefined,
                              cursor: bar.primary ? undefined : 'pointer',
                              ['--bar-color' as string]: color,
                            } as React.CSSProperties}
                            onPointerDown={bar.primary ? (e) => startDrag(e, task, bar.start, bar.end, 'move') : undefined}
                            onClick={() => {
                              if (!justDragged.current) openTask(task.id, bar.date ?? null);
                            }}
                            title={`${task.title} · ${prettyDay(shownStart)}${shownStart !== shownEnd ? ` – ${prettyDay(shownEnd)}` : ''}${repeatLabel ? ` · ${repeatLabel}` : ''}`}
                          >
                            {shortBar && <span className="timeline-bar-hovername">{task.title}</span>}
                            <span className="tl-grip"><GripVertical size={12} /></span>
                            <button
                              type="button"
                              className={`timeline-bar-check ${task.completed ? 'is-checked' : ''}`}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => { e.stopPropagation(); checkBar(); }}
                              aria-label={task.completed ? `Mark “${task.title}” as active` : `Complete “${task.title}”${bar.date ? ` on ${prettyDay(bar.date)}` : ''}`}
                              aria-pressed={task.completed}
                            >
                              {task.completed && <Check size={10} strokeWidth={3} />}
                            </button>
                            <span className="timeline-bar-text">{task.title}</span>
                            {showDesc && <span className="timeline-bar-desc">{notes}</span>}
                            {bar.primary && (
                              <span
                                className="timeline-resize"
                                onPointerDown={(e) => startDrag(e, task, bar.start, bar.end, 'resize')}
                                title="Drag to change the end date"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="timeline-foot">
            <span><i className="tl-legend-dot" /> Drag a bar to move its dates</span>
            <span><i className="tl-legend-handle" /> Drag the right edge to change how long it takes</span>
          </div>
        </>
      )}
    </div>
  );
}
