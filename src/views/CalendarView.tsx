import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { addDays, addMonths, addWeeks, format, getDay, startOfWeek } from 'date-fns';
import { CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, Clock, List, RefreshCw, StickyNote, CheckSquare2, AlertTriangle } from 'lucide-react';
import type { Task } from '../types';
import { addDaysKey, dateKey, monthMatrix, parseKey, prettyDay, prettyTime, shortDate } from '../lib/date';
import { buildDayItems, clockLabel, formatMinLabel, type DayItem } from '../lib/layers';
import { repeatOccurrenceOn } from '../lib/tasks';
import { feedHealth } from '../lib/calendarSync';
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
  conflict: boolean;
}

interface TimelineDrag {
  taskId: string;
  mode: 'move' | 'resize' | 'start';
  startY: number;
  origStart: number;
  origDuration: number;
  origDate: string;
  /** Day column under the pointer while dragging across a multi-day grid. */
  dayKey: string;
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
const MODE_HINT: Record<CalMode, string> = { month: 'Full month grid', week: 'Seven day time grid', '3day': 'Always yesterday, today and tomorrow', day: 'One day, hour by hour', agenda: 'Next two weeks as a list' };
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
    return { ...item, start, duration, lane, columns, conflict: overlapping.length > 1 };
  });
}

const stripMarkdown = (text: string): string => text.replace(/[#>*`_$]/g, ' ').replace(/\s+/g, ' ').trim();

export function CalendarView() {
  const { data, updateTask, toggleTask, toggleTaskOccurrence, notify, syncAllCalendarFeeds, updateSettings } = useStore();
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
  const collapseInactive = !!data.settings.collapseInactive;
  const activeStartMin = clampNum(toMin(data.settings.activeStart ?? '07:00'), 0, DAY_MIN - 60);
  // 00:00 as an end time means midnight at the end of the day, not the start.
  const activeEndRaw = toMin(data.settings.activeEnd ?? '23:00');
  const activeEndMin = Math.min(DAY_MIN, activeEndRaw === 0 ? DAY_MIN : Math.max(activeStartMin + 60, activeEndRaw));
  const useActiveWindow = collapseInactive && (mode === 'day' || mode === 'week' || mode === '3day');
  // Collapse to the exact active start and end times. Do not add extra hours.
  const viewStartMin = useActiveWindow ? activeStartMin : 0;
  const viewEndMin = useActiveWindow ? activeEndMin : DAY_MIN;
  const viewMinutes = Math.max(60, viewEndMin - viewStartMin);
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [syncingCalendars, setSyncingCalendars] = useState(false);
  const [tlDrag, setTlDrag] = useState<TimelineDrag | null>(null);
  const tlDragRef = useRef<TimelineDrag | null>(null);
  const [agendaCount, setAgendaCount] = useState(7);
  const longPressTimer = useRef<number | null>(null);
  const longPressOrigin = useRef<{ x: number; y: number } | null>(null);
  const longPressCleanup = useRef<(() => void) | null>(null);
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

  const monthDays = monthMatrix(cursor.getFullYear(), cursor.getMonth(), weekStartsOn);

  type CalOccurrence = { task: Task; date: string; index: number; projected: boolean };
  const byDay = useMemo(() => {
    const visibleKeys = new Set(monthDays.map((d) => dateKey(d)));
    const map = new Map<string, CalOccurrence[]>();
    data.tasks.forEach((task) => {
      if (!task.dueDate) return;
      // Tasks marked as won't do stay off the calendar.
      if (task.wontDo) return;
      const activeRepeat = task.repeat !== 'none' && !task.completed && !task.wontDo;
      visibleKeys.forEach((key) => {
        let entry: CalOccurrence | null = null;
        if (activeRepeat) {
          const occ = repeatOccurrenceOn(task, key);
          if (!occ) return;
          entry = { task, date: occ.date, index: occ.index, projected: occ.date !== task.dueDate };
        } else if (key === task.dueDate) {
          entry = { task, date: task.dueDate, index: task.repeatIndex ?? 1, projected: false };
        }
        if (!entry) return;
        const bucket = map.get(key) ?? [];
        bucket.push(entry);
        map.set(key, bucket);
      });
    });
    map.forEach((list) => {
      list.sort((a, b) => {
        if (a.task.completed !== b.task.completed) return a.task.completed ? 1 : -1;
        const at = a.task.dueTime ?? '99:99';
        const bt = b.task.dueTime ?? '99:99';
        return at.localeCompare(bt);
      });
    });
    return map;
  }, [data.tasks, cursor, weekStartsOn]);

  const weekStart = dateKey(startOfWeek(cursor, { weekStartsOn: weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6 }));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));
  // The 3 day view always shows yesterday, today and tomorrow around today.
  const threeDays = [addDaysKey(today, -1), today, addDaysKey(today, 1)];
  const agendaDays = Array.from({ length: 14 }, (_, i) => addDaysKey(cursorKey, i));
  const gridDays = mode === 'week' ? weekDays : mode === '3day' ? threeDays : mode === 'day' ? [cursorKey] : [];  const weekdayLabels = weekDays.map((k) => format(parseKey(k), 'EEE'));

  const feedsNeedingSync = data.calendarFeeds.filter((feed) => feedHealth(feed) !== 'ok').length;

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
    if (mode === 'agenda') keys.push(...agendaDays.slice(0, agendaCount));
    keys.forEach((key) => map.set(key, buildDayItems(data, key)));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, mode, cursorKey, weekStart, today, showTaskDetails, agendaCount]);

  const step = (dir: number) => {
    if (mode === 'month') setCursor((c) => addMonths(c, dir));
    else if (mode === 'week') setCursor((c) => addWeeks(c, dir));
    else if (mode === '3day') return; // The window stays on yesterday, today and tomorrow.
    else if (mode === 'day') setCursor((c) => addDays(c, dir));
    else setCursor((c) => addDays(c, dir * 7));
  };

  const goToday = () => setCursor(parseKey(today));

  const scrollGridToMin = (targetMin: number, smooth = false) => {
    const el = scrollRef.current;
    const main = document.querySelector('.main-area') as HTMLElement | null;
    if (!el) return;
    const targetTop = Math.max(0, ((targetMin - viewStartMin) / 60) * HOUR_H - 90);
    if (main) {
      const gridTop = el.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
      const top = Math.max(0, gridTop + targetTop - 12);
      if (smooth && typeof main.scrollTo === 'function') main.scrollTo({ top, behavior: 'smooth' });
      else main.scrollTop = top;
    } else {
      el.scrollTop = targetTop;
    }
  };

  const jumpToNow = () => {
    if (cursorKey !== today) setCursor(parseKey(today));
    window.setTimeout(() => scrollGridToMin(nowMin, true), 80);
  };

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
    const earliest = starts.length > 0 ? Math.min(...starts) : Math.max(viewStartMin, 7 * 60);
    const floorMin = useActiveWindow ? viewStartMin : 7 * 60;
    const targetMin = earliest < floorMin ? Math.max(viewStartMin, earliest - 30) : floorMin;
    const main = document.querySelector('.main-area') as HTMLElement | null;
    const targetTop = Math.max(0, ((targetMin - viewStartMin) / 60) * HOUR_H - 14);
    if (main) {
      const gridTop = el.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
      main.scrollTop = Math.max(0, gridTop + targetTop - 12);
    } else {
      el.scrollTop = targetTop;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, cursorKey]);

  const openItem = (item: DayItem) => {
    if (item.kind === 'task' || item.kind === 'focus') {
      if (item.taskId) openTask(item.taskId, item.occurrenceDate ?? null);
      return;
    }
    if (item.kind === 'event' || item.kind === 'countdown') {
      navigate({ kind: 'countdown' });
      return;
    }
    if (item.kind === 'habit') navigate({ kind: 'habits' });
  };

  const startTimelineDrag = (e: ReactPointerEvent, task: Task, dragMode: 'move' | 'resize' | 'start') => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    const start = clampNum(toMin(task.dueTime), 0, DAY_MIN - MIN_DURATION);
    const duration = clampNum(task.durationMin ?? DEFAULT_DURATION, MIN_DURATION, Math.min(MAX_DURATION, DAY_MIN - start));
    const origDate = task.dueDate ?? '';
    const initial: TimelineDrag = {
      taskId: task.id,
      mode: dragMode,
      startY: e.clientY,
      origStart: start,
      origDuration: duration,
      origDate,
      dayKey: origDate,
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
      const moved = cur.moved || Math.abs(ev.clientY - cur.startY) > 3 || cur.dayKey !== cur.origDate;
      // In the week and 3 day grids, find the day column under the pointer.
      let dayKey = cur.dayKey;
      if (cur.mode === 'move' && mode !== 'day') {
        const cols = Array.from(scrollRef.current?.querySelectorAll('.tg-col') ?? []) as HTMLElement[];
        const hit = cols.find((col) => {
          const rect = col.getBoundingClientRect();
          return ev.clientX >= rect.left && ev.clientX <= rect.right;
        });
        if (hit?.dataset.day) dayKey = hit.dataset.day;
      }
      if (deltaMin !== cur.deltaMin || moved !== cur.moved || dayKey !== cur.dayKey) {
        const next = { ...cur, deltaMin, moved, dayKey };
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
      let duration: number;
      let start: number;
      if (cur.mode === 'resize') {
        duration = clampNum(cur.origDuration + cur.deltaMin, MIN_DURATION, Math.min(MAX_DURATION, DAY_MIN - cur.origStart));
        start = cur.origStart;
      } else if (cur.mode === 'start') {
        const end = cur.origStart + cur.origDuration;
        start = clampNum(cur.origStart + cur.deltaMin, 0, end - MIN_DURATION);
        duration = clampNum(end - start, MIN_DURATION, MAX_DURATION);
      } else {
        duration = cur.origDuration;
        start = clampNum(cur.origStart + cur.deltaMin, 0, DAY_MIN - duration);
      }
      const patch: Partial<Task> = {};
      const dateChanged = cur.mode === 'move' && !!cur.dayKey && cur.dayKey !== cur.origDate;
      if (start !== cur.origStart) patch.dueTime = fmtMin(start);
      if (duration !== cur.origDuration) patch.durationMin = duration;
      if (dateChanged) patch.dueDate = cur.dayKey;
      if (Object.keys(patch).length > 0) {
        const restore: Partial<Task> = { dueTime: fmtMin(cur.origStart), durationMin: cur.origDuration };
        if (cur.origDate) restore.dueDate = cur.origDate;
        updateTask(cur.taskId, patch);
        const timeLabel = prettyTime(fmtMin(start));
        const label = cur.mode === 'resize'
          ? `Duration set to ${formatDurationLabel(duration)}`
          : cur.mode === 'start'
            ? `Start time set to ${timeLabel}`
            : dateChanged
              ? `Moved to ${prettyDay(cur.dayKey)} at ${timeLabel}`
              : `Moved to ${timeLabel}`;
        notify(label, 'success', () => updateTask(cur.taskId, restore));
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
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

  const startLongPress = (e: React.PointerEvent, key: string, timeMin: number) => {
    clearLongPress();
    const origin = { x: e.clientX, y: e.clientY };
    longPressOrigin.current = origin;
    const onMove = (ev: PointerEvent) => {
      // A swipe scrolls or moves the grid. Only a still finger adds a task.
      if (Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) > 10) clearLongPress();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', clearLongPress, { passive: true });
    window.addEventListener('pointercancel', clearLongPress, { passive: true });
    longPressCleanup.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', clearLongPress);
      window.removeEventListener('pointercancel', clearLongPress);
    };
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = null;
      longPressOrigin.current = null;
      openModal({ type: 'quickAdd', defaults: { dueDate: key, dueTime: fmtMin(timeMin) } });
    }, 480);
  };

  const startColPress = (e: React.PointerEvent, key: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('.tg-block, .tg-chip, .tg-active-line, .tg-now')) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const min = clampNum(viewStartMin + ((e.clientY - rect.top) / HOUR_H) * 60, 0, DAY_MIN - MIN_DURATION);
    const snapped = Math.round(min / SNAP_MIN) * SNAP_MIN;
    startLongPress(e, key, snapped);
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
  type ChipOcc = { date: string; index: number; projected: boolean };
  const chip = (task: Task, occ?: ChipOcc, compact = true) => {
    const list = listMap.get(task.listId);
    const color = list?.color ?? '#4f6ef7';
    const projected = !!occ?.projected;
    return (
      <div
        key={`${task.id}-${occ?.date ?? ''}`}
        className={`cal-chip ${task.completed ? 'is-done' : ''} ${projected ? 'is-projected' : ''} ${list?.chore ? 'is-chore' : ''}`}
        style={{ background: `${color}17`, color: 'var(--text)', borderLeftColor: color }}
        draggable={!projected}
        onDragStart={projected ? undefined : (e) => {
          e.stopPropagation();
          e.dataTransfer.setData('text/plain', task.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onClick={(e) => {
          e.stopPropagation();
          openTask(task.id, occ?.date ?? null);
        }}
        title={`${list?.chore ? 'Chore · ' : ''}${task.title}${task.dueTime ? ` · ${prettyTime(task.dueTime)}` : ''}${task.durationMin ? ` · ${formatDurationLabel(task.durationMin)}` : ''}`}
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
      if (tlDrag.mode === 'resize') {
        duration = clampNum(tlDrag.origDuration + tlDrag.deltaMin, MIN_DURATION, Math.min(MAX_DURATION, DAY_MIN - tlDrag.origStart));
        start = tlDrag.origStart;
      } else if (tlDrag.mode === 'start') {
        const end = tlDrag.origStart + tlDrag.origDuration;
        start = clampNum(tlDrag.origStart + tlDrag.deltaMin, 0, end - MIN_DURATION);
        duration = clampNum(end - start, MIN_DURATION, MAX_DURATION);
      } else {
        duration = tlDrag.origDuration;
        start = clampNum(tlDrag.origStart + tlDrag.deltaMin, 0, DAY_MIN - duration);
      }
    }
    // Labels show the whole task time, even on the piece after midnight.
    const labelStart = dragging ? start : item.fullStart ?? start;
    const labelDuration = dragging ? duration : item.fullDuration ?? duration;
    const visStart = useActiveWindow ? Math.max(start, viewStartMin) : start;
    const visEnd = useActiveWindow ? Math.min(start + duration, viewEndMin) : start + duration;
    if (visEnd <= visStart) return null;
    const heightPx = Math.max(20, ((visEnd - visStart) / 60) * HOUR_H);
    const compact = heightPx < 44;
    const veryShort = heightPx < 26;
    const activeDrag = dragging && tlDrag?.moved;
    const canDrag = opts.draggable && item.kind === 'task' && !!task && !item.projected;
    const color = item.color;
    const priority = task?.priority ?? 'none';
    const hasNotes = !!task && task.notes.trim() !== '';
    const hasSubs = !!task && task.subtasks.length > 0;
    const showFullDetails = opts.detailed && showTaskDetails && !compact && item.kind === 'task' && !!task;
    const showIndicator = opts.detailed && showTaskDetails && item.kind === 'task' && !!task && (hasNotes || hasSubs) && (!showFullDetails || compact);
    const priorityClass = item.kind === 'task' ? `prio-${priority}` : '';
    const priorityStyle: CSSProperties = item.kind === 'task'
      ? priority === 'high'
        ? { background: color, color: '#fff', borderLeftColor: 'transparent' }
        : priority === 'low'
          ? { background: 'transparent', color, borderLeftColor: color }
          : { background: `${color}26`, color: '#0f172a', borderLeftColor: color }
      : { background: `${color}1f`, borderLeftColor: color };
    return (
      <div
        key={item.id}
        className={`tg-block kind-${item.kind} ${priorityClass} ${item.done ? 'is-done' : ''} ${compact ? 'is-compact' : ''} ${veryShort ? 'is-very-short' : ''} ${activeDrag ? 'is-dragging' : ''} ${item.conflict ? 'has-conflict' : ''} ${item.chore ? 'is-chore' : ''}`}
        style={{
          top: ((visStart - viewStartMin) / 60) * HOUR_H,
          height: heightPx,
          left: `calc(${(item.lane / item.columns) * 100}% + 2px)`,
          width: `calc(${(1 / item.columns) * 100}% - 4px)`,
          '--bar-color': color,
          ...priorityStyle,
        } as CSSProperties}
        onPointerDown={canDrag && task ? (e) => {
          if ((e.target as HTMLElement).closest('.day-tl-resize, .day-tl-start')) return;
          startTimelineDrag(e, task, 'move');
        } : undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressClickRef.current) return;
          openItem(item);
        }}
        title={`${item.title} · ${clockLabel(labelStart)} – ${clockLabel(labelStart + labelDuration)} · ${formatMinLabel(labelDuration)}${item.conflict ? '. Overlaps another item.' : ''}${canDrag ? `. Drag to move${mode === 'week' || mode === '3day' ? ' to another day or time' : ''}. Hold and drag the top edge to change the start time. Pull the bottom edge to change the duration.` : ''}`}
      >
        {veryShort && <span className="tg-block-hovername">{item.title} · {clockLabel(labelStart)}–{clockLabel(labelStart + labelDuration)}</span>}
        <div className="tg-block-main">
          <div className="tg-block-title-row">
            {item.kind === 'task' && task && (
              <button
                className={`tg-block-check ${task.completed ? 'is-checked' : ''}`}
                onClick={(e) => { e.stopPropagation(); if (item.occurrenceDate) toggleTaskOccurrence(task.id, item.occurrenceDate, item.occurrenceIndex); else toggleTask(task.id); }}
                aria-label={task.completed ? `Mark “${task.title}” as active` : `Complete “${task.title}”`}
                aria-pressed={task.completed}
              >
                {task.completed && <Check size={10} strokeWidth={3} />}
              </button>
            )}
            {!veryShort && <strong>{item.title}</strong>}
            {item.chore && <span className="chore-tag">Chore</span>}
            {item.conflict && (
              <span className="tg-conflict-mark" title="Overlaps another item">
                <AlertTriangle size={11} />
              </span>
            )}
            {showIndicator && (
              <span className="tg-block-indicators" title={hasNotes && hasSubs ? 'Has notes and subtasks' : hasNotes ? 'Has notes' : 'Has subtasks'}>
                {hasNotes && <StickyNote size={11} />}
                {hasSubs && <CheckSquare2 size={11} />}
              </span>
            )}
          </div>
          {!veryShort && (
            <span className="tg-block-time">{clockLabel(labelStart)} – {clockLabel(labelStart + labelDuration)}{!compact ? ` · ${formatMinLabel(labelDuration)}` : ''}</span>
          )}
          {showFullDetails && task && (
            <div className="tg-block-details">
              {hasNotes && <p>{stripMarkdown(task.notes)}</p>}
              {hasSubs && (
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
          <>
            <span
              className="day-tl-start"
              onPointerDown={(e) => startTimelineDrag(e, task, 'start')}
              title="Hold and drag to change the start time"
              aria-hidden="true"
            />
            <span
              className="day-tl-resize"
              onPointerDown={(e) => startTimelineDrag(e, task, 'resize')}
              title="Drag to change duration"
              aria-hidden="true"
            />
          </>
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
          className={`tg-chip kind-${item.kind} ${item.done ? 'is-done' : ''} ${item.chore ? 'is-chore' : ''}`}
          style={{ borderLeftColor: item.color, background: `${item.color}14`, '--bar-color': item.color } as CSSProperties}
          onClick={(e) => { e.stopPropagation(); openItem(item); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openItem(item); } }}
          title={`${item.chore ? 'Chore · ' : ''}${item.title}${item.subtitle ? ` · ${item.subtitle}` : ''}`}
        >
          {task ? (
            <button
              className={`tg-block-check ${task.completed ? 'is-checked' : ''}`}
              onClick={(e) => { e.stopPropagation(); if (item.occurrenceDate) toggleTaskOccurrence(task.id, item.occurrenceDate, item.occurrenceIndex); else toggleTask(task.id); }}
              aria-label={task.completed ? `Mark “${task.title}” as active` : `Complete “${task.title}”`}
              aria-pressed={task.completed}
            >
              {task.completed && <Check size={10} strokeWidth={3} />}
            </button>
          ) : (
            <i style={{ background: item.color }} />
          )}
          <span>{item.title}</span>
          {item.chore && <span className="chore-tag">Chore</span>}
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

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        window.clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
    };
  }, []);

  const dayItems = mode === 'day' ? itemsByDay.get(cursorKey) ?? [] : [];
  const dayPlaced = layoutItems(dayItems);
  const dayAllDay = dayItems.filter((i) => !i.timed);
  const plannedMinutes = dayItems.filter((i) => i.timed).reduce((sum, i) => sum + i.duration, 0);
  const hourMarks: { top: number; label: string }[] = [];
  for (let m = Math.ceil(viewStartMin / 60) * 60; m < viewEndMin; m += 60) {
    hourMarks.push({ top: ((m - viewStartMin) / 60) * HOUR_H, label: hourLabel(m / 60) });
  }
  if (viewStartMin % 60 !== 0) hourMarks.unshift({ top: 0, label: prettyTime(fmtMin(viewStartMin)) });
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
        {(mode === 'month' || mode === 'agenda') && (
          <div className="cal-toolbar">
            <div className="cal-nav">
              <button className="icon-btn cal-arrow" onClick={() => step(-1)} aria-label="Previous"><ChevronLeft size={18} /></button>
              <h2 className="cal-range">{rangeLabel}</h2>
              <button className="icon-btn cal-arrow" onClick={() => step(1)} aria-label="Next"><ChevronRight size={18} /></button>
              <button className="btn btn-ghost btn-sm cal-today-btn" onClick={goToday}>Today</button>
            </div>
            {data.calendarFeeds.length > 0 && (
              <div className="cal-toolbar-right">
                <button
                  className={`btn btn-ghost btn-sm ${feedsNeedingSync > 0 ? 'cal-sync-warn' : ''}`}
                  onClick={async () => {
                    if (syncingCalendars) return;
                    setSyncingCalendars(true);
                    await syncAllCalendarFeeds();
                    setSyncingCalendars(false);
                  }}
                  disabled={syncingCalendars}
                  title={feedsNeedingSync > 0 ? 'Some calendar feeds are old or failed to sync' : 'Sync calendar feeds now'}
                >
                  <RefreshCw size={15} className={syncingCalendars ? 'spin' : ''} /> {syncingCalendars ? 'Syncing…' : 'Sync calendars'}
                </button>
                {feedsNeedingSync > 0 && (
                  <span className="cal-sync-note">
                    {feedsNeedingSync === 1 ? '1 feed needs sync' : `${feedsNeedingSync} feeds need sync`}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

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
                        {dayTasks.slice(0, 3).map((entry) => chip(entry.task, entry))}
                        {dayTasks.length > 3 && <span className="cal-more">+{dayTasks.length - 3} more</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {(mode === 'week' || mode === '3day' || mode === 'day') && (
            <div className={`tg-wrap ${mode === 'day' ? 'is-day-view' : ''} ${mode === 'week' || mode === '3day' ? 'is-multi' : ''}`}>
              <div className="cal-inline-nav">
                {mode !== '3day' && (
                  <>
                    <button className="icon-btn cal-arrow" onClick={() => step(-1)} aria-label="Previous"><ChevronLeft size={18} /></button>
                    <button className="btn btn-ghost btn-sm cal-today-btn" onClick={goToday}>Today</button>
                    <button className="icon-btn cal-arrow" onClick={() => step(1)} aria-label="Next"><ChevronRight size={18} /></button>
                  </>
                )}
                <button className="btn btn-ghost btn-sm cal-today-btn" onClick={jumpToNow} title="Scroll to the current time">Now</button>
                <span className="cal-inline-range">{rangeLabel}</span>
              </div>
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
                          className={`day-allday-item ${item.done ? 'is-done' : ''} ${item.chore ? 'is-chore' : ''}`}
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
              onClick={(e) => { e.stopPropagation(); if (item.occurrenceDate) toggleTaskOccurrence(task.id, item.occurrenceDate, item.occurrenceIndex); else toggleTask(task.id); }}
              aria-label={task.completed ? `Mark “${task.title}” as active` : `Complete “${task.title}”`}
              aria-pressed={task.completed}
            >
              {task.completed && <Check size={10} strokeWidth={3} />}
            </button>
                            )}
                            <strong>{item.title}</strong>
                            {item.chore && <span className="chore-tag">Chore</span>}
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
                <div className="tg-canvas" style={{ ...gridStyle, height: (viewMinutes / 60) * HOUR_H }}>
                  <div className="tg-hours">
                    {hourMarks.map((mark, i) => (
                      <div key={`${mark.label}-${i}`} className="tg-hour" style={{ top: mark.top, height: HOUR_H }}>
                        <span className="tg-hour-label">{mark.label}</span>
                      </div>
                    ))}
                  </div>
                  {useActiveWindow ? (
                    <>
                      <button
                        type="button"
                        className="tg-active-line is-edge is-top"
                        style={{ top: 0 }}
                        onClick={() => updateSettings({ collapseInactive: false })}
                        title="Tap to show all 24 hours"
                      ><span>Active hours · tap to show all 24 hours</span></button>
                      <button
                        type="button"
                        className="tg-active-line is-edge is-bottom"
                        style={{ top: (viewMinutes / 60) * HOUR_H }}
                        onClick={() => updateSettings({ collapseInactive: false })}
                        title="Tap to show all 24 hours"
                      ><span>Tap to show all 24 hours</span></button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="tg-active-line is-start"
                        style={{ top: ((activeStartMin - viewStartMin) / 60) * HOUR_H }}
                        onClick={() => updateSettings({ collapseInactive: true })}
                        title="Tap to hide inactive hours before this time"
                      ><span>Active start {prettyTime(fmtMin(activeStartMin))}</span></button>
                      <button
                        type="button"
                        className="tg-active-line is-end"
                        style={{ top: ((activeEndMin - viewStartMin) / 60) * HOUR_H }}
                        onClick={() => updateSettings({ collapseInactive: true })}
                        title="Tap to hide inactive hours after this time"
                      ><span>Active end {prettyTime(fmtMin(Math.min(DAY_MIN - 1, activeEndMin)))}</span></button>
                    </>
                  )}
                  {gridDays.map((key) => {
                    const placed = layoutItems(itemsByDay.get(key) ?? []);
                    const isToday = key === today;
                    return (
                      <div
                        key={key}
                        data-day={key}
                        className={`tg-col ${isToday ? 'is-today' : ''} ${tlDrag && tlDrag.mode === 'move' && tlDrag.moved && tlDrag.dayKey === key && tlDrag.dayKey !== tlDrag.origDate ? 'is-drop-target' : ''}`}
                        onPointerDown={(e) => startColPress(e, key)}
                      >
                        {isToday && nowMin >= viewStartMin && nowMin <= viewEndMin && (
                          <div className="tg-now" style={{ top: ((nowMin - viewStartMin) / 60) * HOUR_H }}>
                            <span />
                          </div>
                        )}
                        {placed.map((item) => renderBlock(item, { draggable: mode === 'day' || mode === 'week' || mode === '3day', detailed: mode === 'day' }))}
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
              {agendaDays.slice(0, agendaCount).every((k) => (itemsByDay.get(k) ?? []).length === 0) ? (
                <EmptyState title="A quiet fortnight" />
              ) : (
                agendaDays.slice(0, agendaCount).map((key) => {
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
                                <TaskRow task={task} showList occurrenceDate={item.occurrenceDate} occurrenceIndex={item.occurrenceIndex} />
                                {taskDetailBlock(task)}
                              </div>
                            );
                          }
                          return (
                            <div key={item.id} className="agenda-entry">
                              <button
                                type="button"
                                className={`agenda-layer-row kind-${item.kind} ${item.done ? 'is-done' : ''} ${item.chore ? 'is-chore' : ''}`}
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
              {agendaCount < 14 && (
                <button className="btn btn-ghost btn-sm" onClick={() => setAgendaCount((n) => Math.min(14, n + 7))}>
                  Load more days
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
