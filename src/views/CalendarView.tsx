import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { addDays, addMonths, addWeeks, format, getDay, startOfWeek } from 'date-fns';
import { CalendarDays, CalendarPlus, CalendarRange, Check, ChevronLeft, ChevronRight, Clock, List, RefreshCw, SlidersHorizontal } from 'lucide-react';
import type { Task } from '../types';
import { addDaysKey, dateKey, monthMatrix, parseKey, prettyDay, prettyTime, shortDate } from '../lib/date';
import { buildDayItems, clockLabel, formatMinLabel, type DayItem } from '../lib/layers';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { EmptyState } from '../components/EmptyState';
import { TaskRow } from '../components/TaskRow';
import { ViewMenu } from '../components/ViewMenu';

type CalMode = 'month' | 'week' | '3day' | 'day' | 'agenda';

const HOUR_H = 64;
const DAY_MIN = 24 * 60;
const SNAP_MIN = 5;
const MIN_DURATION = 15;
const DEFAULT_DURATION = 30;
const MAX_DURATION = 12 * 60;

interface PlacedItem extends DayItem {
  lane: number;
  columns: number;
}

interface TimelineDrag {
  taskId: string;
  mode: 'move' | 'resize';
  startY: number;
  origStart: number;
  origDuration: number;
  deltaMin: number;
  moved: boolean;
}

const clampNum = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

const toMin = (time?: string): number => {
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

const fmtMin = (min: number): string => {
  const c = clampNum(Math.round(min), 0, DAY_MIN - 1);
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
};

const formatDurationLabel = (min: number): string => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${Math.round(min)}m`);

const hourLabel = (h: number): string => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);

const MODE_LABEL: Record<CalMode, string> = { month: 'Month', week: 'Week', '3day': '3 days', day: 'Day', agenda: 'Agenda' };
const MODE_HINT: Record<CalMode, string> = { month: 'Full month grid', week: 'Seven day time grid', '3day': 'Three day time grid', day: 'One day, hour by hour', agenda: 'Next two weeks as a list' };
const MODES: CalMode[] = ['month', 'week', '3day', 'day', 'agenda'];
const MODE_ICON: Record<CalMode, ComponentType<{ size?: number }>> = { month: CalendarDays, week: CalendarRange, '3day': ColumnsIcon, day: Clock, agenda: List };
function ColumnsIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16M15 4v16" />
    </svg>
  );
}

function layoutItems(items: DayItem[]): PlacedItem[] {
  const base = items
    .filter((t) => t.timed)
    .map((item) => ({
      item,
      start: clampNum(item.start, 0, DAY_MIN - 5),
      duration: clampNum(item.duration, 1, DAY_MIN - clampNum(item.start, 0, DAY_MIN - 5)),
    }))
    .sort((a, b) => a.start - b.start || b.duration - a.duration);

  const laneEnds: number[] = [];
  const withLane = base.map(({ item, start, duration }) => {
    let lane = laneEnds.findIndex((end) => end <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(start + duration);
    } else {
      laneEnds[lane] = start + duration;
    }
    return { item, start, duration, lane };
  });

  return withLane.map(({ item, start, duration, lane }) => {
    const overlapping = withLane.filter((other) => other.start < start + duration && other.start + other.duration > start);
    const columns = Math.max(1, ...overlapping.map((other) => other.lane + 1));
    return { ...item, start, duration, lane, columns };
  });
}

const stripMarkdown = (text: string): string => text.replace(/[#>*`_$]/g, ' ').replace(/\s+/g, ' ').trim();

export function CalendarView() {
  const { data, updateTask, toggleTask, notify, syncAllCalendarFeeds } = useStore();
  const { openTask, navigate, openModal } = useUi();
  const today = dateKey();
  const weekStartsOn = data.settings.weekStartsOn;
  const showTaskDetails = data.settings.showTaskDetails;
  const [cursor, setCursor] = useState(() => parseKey(today));
  const [mode, setMode] = useState<CalMode>(() => {
    try {
      const saved = localStorage.getItem('tempo.calendar.mode');
      if (saved && ['month', 'week', '3day', 'day', 'agenda'].includes(saved)) return saved as CalMode;
    } catch {
      // ignore
    }
    return 'month';
  });
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [syncingCalendars, setSyncingCalendars] = useState(false);
  const [tlDrag, setTlDrag] = useState<TimelineDrag | null>(null);
  const tlDragRef = useRef<TimelineDrag | null>(null);
  const suppressClickRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const alldayRef = useRef<HTMLDivElement>(null);

  // The day header and all-day row move left and right with the time grid.
  const syncGridScroll = () => {
    const x = scrollRef.current?.scrollLeft ?? 0;
    if (headRef.current) headRef.current.style.transform = `translateX(${-x}px)`;
    if (alldayRef.current) alldayRef.current.style.transform = `translateX(${-x}px)`;
  };

  const cursorKey = dateKey(cursor);

  const taskMap = useMemo(() => new Map(data.tasks.map((t) => [t.id, t])), [data.tasks]);
  const listMap = useMemo(() => new Map(data.lists.map((l) => [l.id, l])), [data.lists]);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    data.tasks.forEach((task) => {
      if (!task.dueDate) return;
      const bucket = map.get(task.dueDate) ?? [];
      bucket.push(task);
      map.set(task.dueDate, bucket);
    });
    map.forEach((list) => {
      list.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const at = a.dueTime ?? '99:99';
        const bt = b.dueTime ?? '99:99';
        return at.localeCompare(bt);
      });
    });
    return map;
  }, [data.tasks]);

  const weekStart = dateKey(startOfWeek(cursor, { weekStartsOn: weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6 }));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));
  const threeDays = Array.from({ length: 3 }, (_, i) => addDaysKey(cursorKey, i));
  const agendaDays = Array.from({ length: 14 }, (_, i) => addDaysKey(cursorKey, i));
  const monthDays = monthMatrix(cursor.getFullYear(), cursor.getMonth(), weekStartsOn);
  const gridDays = mode === 'week' ? weekDays : mode === '3day' ? threeDays : mode === 'day' ? [cursorKey] : [];
  const weekdayLabels = weekDays.map((k) => format(parseKey(k), 'EEE'));

  const rangeLabel =
    mode === 'month'
      ? format(cursor, 'MMMM yyyy')
      : mode === 'week'
        ? `${prettyDay(weekDays[0])} – ${prettyDay(weekDays[6], { year: true })}`
        : mode === '3day'
          ? `${prettyDay(threeDays[0])} – ${prettyDay(threeDays[2], { year: true })}`
          : mode === 'day'
            ? prettyDay(cursorKey, { weekday: true, year: true })
            : `${prettyDay(agendaDays[0])} – ${prettyDay(agendaDays[13], { year: true })}`;

  // Items for every visible day, filtered by the timeline layers in settings.
  const itemsByDay = useMemo(() => {
    const map = new Map<string, DayItem[]>();
    const keys: string[] = [];
    if (mode === 'week' || mode === '3day' || mode === 'day') keys.push(...gridDays);
    if (mode === 'agenda') keys.push(...agendaDays);
    keys.forEach((key) => map.set(key, buildDayItems(data, key)));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, mode, cursorKey, weekStart, today, showTaskDetails]);

  const step = (dir: number) => {
    if (mode === 'month') setCursor((c) => addMonths(c, dir));
    else if (mode === 'week') setCursor((c) => addWeeks(c, dir));
    else if (mode === '3day') setCursor((c) => addDays(c, dir * 3));
    else if (mode === 'day') setCursor((c) => addDays(c, dir));
    else setCursor((c) => addDays(c, dir * 7));
  };

  const goToday = () => setCursor(parseKey(today));

  const switchMode = (next: CalMode) => {
    setMode(next);
    try { localStorage.setItem('tempo.calendar.mode', next); } catch { /* ignore */ }
  };

  useEffect(() => {
    try { localStorage.setItem('tempo.calendar.mode', mode); } catch { /* ignore */ }
  }, [mode]);

  const openDay = (key: string) => {
    setCursor(parseKey(key));
    setMode('day');
  };

  // Scroll the time grid near the first timed item, or 7 AM.
  useEffect(() => {
    if (mode !== 'day' && mode !== 'week' && mode !== '3day') return;
    const el = scrollRef.current;
    if (!el) return;
    const starts: number[] = [];
    gridDays.forEach((key) => {
      (itemsByDay.get(key) ?? []).forEach((item) => {
        if (item.timed) starts.push(item.start);
      });
    });
    const earliest = starts.length > 0 ? Math.min(...starts) : 7 * 60;
    const targetMin = earliest < 7 * 60 ? Math.max(0, earliest - 30) : 7 * 60;
    el.scrollTop = Math.max(0, (targetMin / 60) * HOUR_H - 14);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, cursorKey]);

  const openItem = (item: DayItem) => {
    if (item.kind === 'task' || item.kind === 'focus') {
      if (item.taskId) openTask(item.taskId);
      return;
    }
    if (item.kind === 'event' || item.kind === 'countdown') {
      navigate({ kind: 'countdown' });
      return;
    }
    if (item.kind === 'habit') navigate({ kind: 'habits' });
  };

  const startTimelineDrag = (e: ReactPointerEvent, task: Task, dragMode: 'move' | 'resize') => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    const start = clampNum(toMin(task.dueTime), 0, DAY_MIN - MIN_DURATION);
    const duration = clampNum(task.durationMin ?? DEFAULT_DURATION, MIN_DURATION, Math.min(MAX_DURATION, DAY_MIN - start));
    const initial: TimelineDrag = {
      taskId: task.id,
      mode: dragMode,
      startY: e.clientY,
      origStart: start,
      origDuration: duration,
      deltaMin: 0,
      moved: false,
    };
    tlDragRef.current = initial;
    setTlDrag(initial);

    const onMove = (ev: PointerEvent) => {
      const cur = tlDragRef.current;
      if (!cur) return;
      const rawDelta = ((ev.clientY - cur.startY) / HOUR_H) * 60;
      const deltaMin = Math.round(rawDelta / SNAP_MIN) * SNAP_MIN;
      const moved = cur.moved || Math.abs(ev.clientY - cur.startY) > 3;
      if (deltaMin !== cur.deltaMin || moved !== cur.moved) {
        const next = { ...cur, deltaMin, moved };
        tlDragRef.current = next;
        setTlDrag(next);
      }
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      const cur = tlDragRef.current;
      tlDragRef.current = null;
      setTlDrag(null);
      if (!cur || !cur.moved) return;
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 80);
      const duration = cur.mode === 'resize'
        ? clampNum(cur.origDuration + cur.deltaMin, MIN_DURATION, Math.min(MAX_DURATION, DAY_MIN - cur.origStart))
        : cur.origDuration;
      const start = cur.mode === 'move'
        ? clampNum(cur.origStart + cur.deltaMin, 0, DAY_MIN - duration)
        : cur.origStart;
      const patch: Partial<Task> = {};
      if (start !== cur.origStart) patch.dueTime = fmtMin(start);
      if (duration !== cur.origDuration) patch.durationMin = duration;
      if (Object.keys(patch).length > 0) {
        updateTask(cur.taskId, patch);
        const label = cur.mode === 'resize' ? `Duration set to ${formatDurationLabel(duration)}` : `Moved to ${prettyTime(fmtMin(start))}`;
        notify(label, 'success');
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const dropOnDay = (key: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const task = data.tasks.find((t) => t.id === id);
    if (!task || task.dueDate === key) return;
    updateTask(id, { dueDate: key });
    notify(`Moved “${task.title}” to ${prettyDay(key)}`, 'success');
  };

  const dragProps = (key: string) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(key);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver((cur) => (cur === key ? null : cur));
    },
    onDrop: (e: React.DragEvent) => dropOnDay(key, e),
  });

  // Month view chips stay clean: no checkbox here. Checkboxes live in the time views.
  const chip = (task: Task, compact = true) => {
    const list = listMap.get(task.listId);
    const color = list?.color ?? '#4f6ef7';
    return (
      <div
        key={task.id}
        className={`cal-chip ${task.completed ? 'is-done' : ''}`}
        style={{ background: `${color}17`, color: 'var(--text)', borderLeftColor: color }}
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.setData('text/plain', task.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onClick={(e) => {
          e.stopPropagation();
          openTask(task.id);
        }}
        title={`${task.title}${task.dueTime ? ` · ${prettyTime(task.dueTime)}` : ''}${task.durationMin ? ` · ${formatDurationLabel(task.durationMin)}` : ''}`}
      >
        {compact && <span className="cal-chip-time">{task.dueTime ? prettyTime(task.dueTime).replace(':00', '') : ''}</span>}
        <span className="cal-chip-title">{task.title}</span>
      </div>
    );
  };

  const renderBlock = (item: PlacedItem, opts: { draggable: boolean; detailed: boolean }) => {
    const task = item.taskId ? taskMap.get(item.taskId) : undefined;
    const dragging = !!task && tlDrag?.taskId === task.id && item.kind === 'task';
    let start = item.start;
    let duration = item.duration;
    if (dragging && tlDrag) {
      duration = tlDrag.mode === 'resize'
        ? clampNum(tlDrag.origDuration + tlDrag.deltaMin, MIN_DURATION, Math.min(MAX_DURATION, DAY_MIN - tlDrag.origStart))
        : tlDrag.origDuration;
      start = tlDrag.mode === 'move'
        ? clampNum(tlDrag.origStart + tlDrag.deltaMin, 0, DAY_MIN - duration)
        : tlDrag.origStart;
    }
    const heightPx = Math.max(20, (duration / 60) * HOUR_H);
    const compact = heightPx < 44;
    const veryShort = heightPx < 26;
    const activeDrag = dragging && tlDrag?.moved;
    const canDrag = opts.draggable && item.kind === 'task' && !!task;
    const color = item.color;
    return (
      <div
        key={item.id}
        className={`tg-block kind-${item.kind} ${item.done ? 'is-done' : ''} ${compact ? 'is-compact' : ''} ${veryShort ? 'is-very-short' : ''} ${activeDrag ? 'is-dragging' : ''}`}
        style={{
          top: (start / 60) * HOUR_H,
          height: heightPx,
          left: `calc(${(item.lane / item.columns) * 100}% + 2px)`,
          width: `calc(${(1 / item.columns) * 100}% - 4px)`,
          background: `${color}1f`,
          borderLeftColor: color,
          '--bar-color': color,
        } as CSSProperties}
        onPointerDown={canDrag && task ? (e) => {
          if ((e.target as HTMLElement).closest('.day-tl-resize')) return;
          startTimelineDrag(e, task, 'move');
        } : undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressClickRef.current) return;
          openItem(item);
        }}
        title={`${item.title} · ${clockLabel(start)} – ${clockLabel(start + duration)} · ${formatMinLabel(duration)}${canDrag ? '. Drag to move. Pull the bottom edge to change duration.' : ''}`}
      >
        {veryShort && <span className="tg-block-hovername">{item.title}</span>}
        <div className="tg-block-main">
          <div className="tg-block-title-row">
            {item.kind === 'task' && task && (
              <button
                className={`tg-block-check ${task.completed ? 'is-checked' : ''}`}
                onClick={(e) => { e.stopPropagation(); toggleTask(task.id); }}
                aria-label={task.completed ? `Mark “${task.title}” as active` : `Complete “${task.title}”`}
                aria-pressed={task.completed}
              >
                {task.completed && <Check size={10} strokeWidth={3} />}
              </button>
            )}
            <strong>{item.title}</strong>
          </div>
          {!compact ? (
            <span className="tg-block-time">{clockLabel(start)} – {clockLabel(start + duration)} · {formatMinLabel(duration)}</span>
          ) : (
            <span className="tg-block-time">{clockLabel(start)} · {formatMinLabel(duration)}</span>
          )}
          {opts.detailed && showTaskDetails && !compact && item.kind === 'task' && task && (
            <div className="tg-block-details">
              {task.notes.trim() !== '' && <p>{stripMarkdown(task.notes)}</p>}
              {task.subtasks.length > 0 && (
                <ul>
                  {task.subtasks.map((st) => (
                    <li key={st.id} className={st.done ? 'is-done' : ''}>{st.done ? '✓' : '○'} {st.title}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        {canDrag && task && (
          <span
            className="day-tl-resize"
            onPointerDown={(e) => startTimelineDrag(e, task, 'resize')}
            title="Drag to change duration"
            aria-hidden="true"
          />
        )}
      </div>
    );
  };

  const renderAllDayChips = (items: DayItem[]) =>
    items.filter((i) => !i.timed).map((item) => {
      const task = item.kind === 'task' && item.taskId ? taskMap.get(item.taskId) : undefined;
      return (
        <div
          key={item.id}
          role="button"
          tabIndex={0}
          className={`tg-chip kind-${item.kind} ${item.done ? 'is-done' : ''}`}
          style={{ borderLeftColor: item.color, background: `${item.color}14`, '--bar-color': item.color } as CSSProperties}
          onClick={(e) => { e.stopPropagation(); openItem(item); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openItem(item); } }}
          title={`${item.title}${item.subtitle ? ` · ${item.subtitle}` : ''}`}
        >
          {task ? (
            <button
              className={`tg-block-check ${task.completed ? 'is-checked' : ''}`}
              onClick={(e) => { e.stopPropagation(); toggleTask(task.id); }}
              aria-label={task.completed ? `Mark “${task.title}” as active` : `Complete “${task.title}”`}
              aria-pressed={task.completed}
            >
              {task.completed && <Check size={10} strokeWidth={3} />}
            </button>
          ) : (
            <i style={{ background: item.color }} />
          )}
          <span>{item.title}</span>
        </div>
      );
    });

  const taskDetailBlock = (task: Task | undefined) => {
    if (!showTaskDetails || !task) return null;
    if (!task.notes.trim() && task.subtasks.length === 0) return null;
    return (
      <div className="agenda-task-details">
        {task.notes.trim() !== '' && <p>{task.notes}</p>}
        {task.subtasks.length > 0 && (
          <ul>
            {task.subtasks.map((st) => (
              <li key={st.id} className={st.done ? 'is-done' : ''}><span>{st.done ? '✓' : '○'}</span>{st.title}</li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const dayItems = mode === 'day' ? itemsByDay.get(cursorKey) ?? [] : [];
  const dayPlaced = layoutItems(dayItems);
  const dayAllDay = dayItems.filter((i) => !i.timed);
  const plannedMinutes = dayItems.filter((i) => i.timed).reduce((sum, i) => sum + i.duration, 0);
  const gridTemplate = `56px repeat(${Math.max(1, gridDays.length)}, minmax(0, 1fr))`;
  const columnMinWidth = mode === 'week' ? 118 : mode === '3day' ? 220 : 0;
  const gridStyle: CSSProperties = {
    gridTemplateColumns: gridTemplate,
    minWidth: columnMinWidth ? `calc(56px + ${gridDays.length * columnMinWidth}px)` : undefined,
  };

  return (
    <div className="tool-page calendar-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <div className="page-title-row">
              <h1 className="page-title">Calendar</h1>
              <ViewMenu
                label="View"
                value={mode}
                onChange={(v) => switchMode(v)}
                ariaLabel="Calendar view"
                groups={[
                  {
                    label: 'Calendar views',
                    options: MODES.map((m) => {
                      const Icon = MODE_ICON[m];
                      return { value: m, label: MODE_LABEL[m], hint: MODE_HINT[m], icon: <Icon size={16} /> };
                    }),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <div className="cal-toolbar">
          <div className="cal-nav">
            <button className="icon-btn cal-arrow" onClick={() => step(-1)} aria-label="Previous"><ChevronLeft size={18} /></button>
            <h2 className="cal-range">{rangeLabel}</h2>
            <button className="icon-btn cal-arrow" onClick={() => step(1)} aria-label="Next"><ChevronRight size={18} /></button>
            <button className="btn btn-ghost btn-sm cal-today-btn" onClick={goToday}>Today</button>
          </div>
          <div className="cal-toolbar-right">
            {data.calendarFeeds.length > 0 && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={async () => {
                  if (syncingCalendars) return;
                  setSyncingCalendars(true);
                  await syncAllCalendarFeeds();
                  setSyncingCalendars(false);
                }}
                disabled={syncingCalendars}
              >
                <RefreshCw size={15} className={syncingCalendars ? 'spin' : ''} /> {syncingCalendars ? 'Syncing…' : 'Sync calendars'}
              </button>
            )}
            <button className="btn btn-ghost btn-sm" onClick={() => openModal({ type: 'settings', tab: 'integrations' })} title="Add or manage external calendars">
              <CalendarPlus size={15} /> Calendars
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => openModal({ type: 'settings', tab: 'timeline' })}>
              <SlidersHorizontal size={15} /> Layers
            </button>
          </div>
        </div>

        <div className="cal-main panel">
          {mode === 'month' && (
            <>
              <div className="cal-weekdays">
                {weekdayLabels.map((w) => <span key={w}>{w}</span>)}
              </div>
              <div className="cal-grid">
                {monthDays.map((date) => {
                  const key = dateKey(date);
                  const inMonth = date.getMonth() === cursor.getMonth();
                  const dayTasks = byDay.get(key) ?? [];
                  const isToday = key === today;
                  const dow = getDay(date);
                  return (
                    <div
                      key={key}
                      className={`cal-cell ${inMonth ? '' : 'is-other'} ${isToday ? 'is-today' : ''} ${key === cursorKey ? 'is-selected' : ''} ${dragOver === key ? 'is-over' : ''} ${dow === 0 || dow === 6 ? 'is-weekend' : ''}`}
                      onClick={() => openDay(key)}
                      {...dragProps(key)}
                    >
                      <div className="cal-cell-top">
                        <span className="cal-daynum">{date.getDate()}</span>
                        {isToday && <span className="cal-today-tag">Today</span>}
                        {dayTasks.length > 0 && <span className="cal-more-dot" title={`${dayTasks.length} tasks`} />}
                      </div>
                      <div className="cal-cell-tasks">
                        {dayTasks.slice(0, 3).map((task) => chip(task))}
                        {dayTasks.length > 3 && <span className="cal-more">+{dayTasks.length - 3} more</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {(mode === 'week' || mode === '3day' || mode === 'day') && (
            <div className={`tg-wrap ${mode === 'day' ? 'is-day-view' : ''}`}>
              {mode === 'day' && (
                <div className="day-tl-top">
                  <div>
                    <span className="eyebrow">Day timeline</span>
                    <h3>{format(parseKey(cursorKey), 'EEEE, MMMM d')}</h3>
                  </div>
                  <div className="day-tl-summary">
                    <span><Clock size={13} /> {formatMinLabel(plannedMinutes) || '0m'} planned</span>
                    <span>{dayPlaced.length} timed · {dayAllDay.length} all day</span>
                    {cursorKey === today && <span className="pill pill-accent">Today</span>}
                  </div>
                </div>
              )}

              {mode === 'day' && dayAllDay.length > 0 && (
                <div className="day-tl-untimed">
                  <span className="eyebrow">All day · no set time</span>
                  <div className="day-allday-list">
                    {dayAllDay.map((item) => {
                      const task = item.taskId ? taskMap.get(item.taskId) : undefined;
                      const detailed = showTaskDetails && item.kind === 'task' && !!task;
                      return (
                        <div
                          key={item.id}
                          className={`day-allday-item ${item.done ? 'is-done' : ''}`}
                          style={{ borderLeftColor: item.color, '--bar-color': item.color } as CSSProperties}
                          onClick={() => openItem(item)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => { if (e.key === 'Enter') openItem(item); }}
                        >
                          <div className="day-allday-head">
                            {item.kind === 'task' && task && (
                              <button
                                className={`tg-block-check ${task.completed ? 'is-checked' : ''}`}
                                onClick={(e) => { e.stopPropagation(); toggleTask(task.id); }}
                                aria-label={task.completed ? `Mark “${task.title}” as active` : `Complete “${task.title}”`}
                                aria-pressed={task.completed}
                              >
                                {task.completed && <Check size={10} strokeWidth={3} />}
                              </button>
                            )}
                            <strong>{item.title}</strong>
                            {item.subtitle && <span>{item.subtitle}</span>}
                          </div>
                          {detailed && task && (
                            <div className="day-allday-details">
                              {task.notes.trim() !== '' && <p>{task.notes}</p>}
                              {task.subtasks.length > 0 && (
                                <ul>
                                  {task.subtasks.map((st) => (
                                    <li key={st.id} className={st.done ? 'is-done' : ''}>{st.done ? '✓' : '○'} {st.title}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="tg-hscroll">
                <div className="tg-head" ref={headRef} style={gridStyle}>
                  <span className="tg-corner" />
                  {gridDays.map((key) => {
                    const date = parseKey(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`tg-day-head ${key === today ? 'is-today' : ''} ${key === cursorKey && mode === 'day' ? 'is-selected' : ''}`}
                        onClick={() => openDay(key)}
                        title={mode === 'day' ? prettyDay(key, { weekday: true }) : `Open ${prettyDay(key)} in day view`}
                      >
                        <span>{format(date, 'EEE')}</span>
                        <strong>{date.getDate()}</strong>
                        <em>{format(date, 'MMM')}</em>
                      </button>
                    );
                  })}
                </div>
              </div>

              {mode !== 'day' && (
                <div className="tg-hscroll">
                  <div className="tg-allday" ref={alldayRef} style={gridStyle}>
                    <span className="tg-allday-label">All day</span>
                    {gridDays.map((key) => (
                      <div key={key} className="tg-allday-col">
                        {renderAllDayChips(itemsByDay.get(key) ?? [])}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="tg-scroll" ref={scrollRef} onScroll={syncGridScroll}>
                <div className="tg-canvas" style={{ ...gridStyle, height: (DAY_MIN / 60) * HOUR_H }}>
                  <div className="tg-hours">
                    {Array.from({ length: 24 }, (_, h) => (
                      <div key={h} className="tg-hour" style={{ top: h * HOUR_H, height: HOUR_H }}>
                        <span className="tg-hour-label">{hourLabel(h)}</span>
                      </div>
                    ))}
                  </div>
                  {gridDays.map((key) => {
                    const placed = layoutItems(itemsByDay.get(key) ?? []);
                    const isToday = key === today;
                    return (
                      <div key={key} className={`tg-col ${isToday ? 'is-today' : ''}`}>
                        {isToday && (
                          <div className="tg-now" style={{ top: (nowMin / 60) * HOUR_H }}>
                            <span />
                          </div>
                        )}
                        {placed.map((item) => renderBlock(item, { draggable: mode === 'day', detailed: mode === 'day' }))}
                        {placed.length === 0 && mode === 'day' && (
                          <div className="day-tl-empty">
                            <Clock size={20} />
                            <p>No timed items for this day.</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          )}

          {mode === 'agenda' && (
            <div className="agenda-list">
              {agendaDays.every((k) => (itemsByDay.get(k) ?? []).length === 0) ? (
                <EmptyState title="A quiet fortnight" />
              ) : (
                agendaDays.map((key) => {
                  const items = itemsByDay.get(key) ?? [];
                  if (items.length === 0) return null;
                  const date = parseKey(key);
                  return (
                    <div key={key} className={`agenda-day ${key === today ? 'is-today' : ''} ${key === cursorKey ? 'is-selected' : ''}`}>
                      <button className="agenda-date" onClick={() => openDay(key)}>
                        <span className="agenda-dow">{format(date, 'EEE')}</span>
                        <strong className="agenda-num">{date.getDate()}</strong>
                        <span className="agenda-mon">{format(date, 'MMM')}</span>
                        {key === today && <em>Today</em>}
                      </button>
                      <div className="agenda-tasks">
                        {items.map((item) => {
                          if (item.kind === 'task' && item.taskId) {
                            const task = taskMap.get(item.taskId);
                            if (!task) return null;
                            return (
                              <div key={item.id} className="agenda-entry">
                                <TaskRow task={task} showList />
                                {taskDetailBlock(task)}
                              </div>
                            );
                          }
                          return (
                            <div key={item.id} className="agenda-entry">
                              <button
                                type="button"
                                className={`agenda-layer-row kind-${item.kind} ${item.done ? 'is-done' : ''}`}
                                style={{ borderLeftColor: item.color, background: `${item.color}12` }}
                                onClick={() => openItem(item)}
                              >
                                <span className="agenda-layer-dot" style={{ background: item.color }} />
                                <span className="agenda-layer-text">
                                  <strong>{item.title}</strong>
                                  <em>{item.subtitle ?? (item.kind === 'focus' ? 'Focus record' : item.kind)}</em>
                                </span>
                              </button>
                              {showTaskDetails && item.kind === 'focus' && item.taskId && taskDetailBlock(taskMap.get(item.taskId))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
