import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Circle,
  Hourglass,
  ListTodo,
  Plus,
  Repeat2,
  Sparkles,
  Timer,
} from 'lucide-react';
import { format } from 'date-fns';
import { countdownLabel, nextCountdownTarget } from '../lib/countdown';
import { dateKey, parseKey, prettyDay, prettyTime } from '../lib/date';
import { habitsOnDay, isGoal, isHabitDone, habitCountTarget, habitDurationTarget, habitKind, habitRawValue } from '../lib/habits';
import { buildDayItems, formatMinLabel } from '../lib/layers';
import { parseTaskInput } from '../lib/nlp';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { taskTimeLabel } from '../lib/tasks';
import { ListGlyph } from '../components/ListIcon';

export function TodayView() {
  const { data, addTask, toggleTask, toggleHabit, notify } = useStore();
  const { navigate, openTask, openModal } = useUi();
  const today = dateKey();
  const now = new Date();
  const [text, setText] = useState('');

  const parsed = useMemo(
    () => (text.trim() ? parseTaskInput(text, data.lists, new Date(), { commands: true }) : null),
    [text, data.lists],
  );

  const submit = () => {
    if (!text.trim() || !parsed) return;
    addTask({
      title: parsed.title,
      listId: parsed.listId ?? 'inbox',
      dueDate: parsed.dueDate ?? today,
      dueTime: parsed.dueTime,
      priority: parsed.priority,
      tags: parsed.tags,
      repeat: parsed.repeat,
      repeatEvery: parsed.repeatEvery,
      durationMin: parsed.durationMin,
    });
    setText('');
  };

  const listMap = useMemo(() => new Map(data.lists.map((l) => [l.id, l])), [data.lists]);

  const todaysTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => !t.completed && !t.wontDo && t.dueDate && t.dueDate <= today)
        .sort((a, b) => {
          const ao = a.dueDate! < today ? 0 : 1;
          const bo = b.dueDate! < today ? 0 : 1;
          if (ao !== bo) return ao - bo;
          const at = a.dueTime ?? '99:99';
          const bt = b.dueTime ?? '99:99';
          return at.localeCompare(bt) || a.order - b.order;
        }),
    [data.tasks, today],
  );
  const doneToday = useMemo(
    () => data.tasks.filter((t) => t.completed && t.completedAt && dateKey(new Date(t.completedAt)) === today).length,
    [data.tasks, today],
  );
  const totalToday = todaysTasks.length + doneToday;
  const progress = totalToday === 0 ? 0 : Math.round((doneToday / totalToday) * 100);

  const todaysHabits = useMemo(() => habitsOnDay(data.habits.filter((h) => !isGoal(h)), today), [data.habits, today]);
  const habitDone = todaysHabits.filter((h) => isHabitDone(h, today)).length;

  const dayItems = useMemo(
    () =>
      buildDayItems(data, today, now)
        .filter((item) => item.kind !== 'task')
        .sort((a, b) => (a.timed === b.timed ? a.start - b.start : a.timed ? -1 : 1))
        .slice(0, 6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, today],
  );

  const focusMinutes = useMemo(
    () =>
      data.focusSessions
        .filter((s) => dateKey(new Date(s.endedAt)) === today)
        .reduce((sum, s) => sum + s.minutes, 0),
    [data.focusSessions, today],
  );

  const nextMoment = useMemo(() => {
    const upcoming = data.countdowns
      .map((event) => ({ event, info: nextCountdownTarget(event, now) }))
      .filter((x) => !x.info.past)
      .sort((a, b) => a.info.target.getTime() - b.info.target.getTime());
    return upcoming[0] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.countdowns]);

  const habitDetail = (habit: (typeof todaysHabits)[number]) => {
    const kind = habitKind(habit);
    if (kind === 'count') return `${habitRawValue(habit, today)}/${habitCountTarget(habit)}${habit.unit ?? ''}`;
    if (kind === 'duration') return `${habitRawValue(habit, today)}/${habitDurationTarget(habit)}${habit.unit ?? 'm'}`;
    return '';
  };

  return (
    <div className="tool-page today-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Today</h1>
            <p className="page-sub">{format(now, 'EEEE, MMMM d')}</p>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-ghost" onClick={() => navigate({ kind: 'focus' })}>
              <Timer size={16} /> Focus
            </button>
            <button className="btn btn-primary" onClick={() => openModal({ type: 'quickAdd', defaults: { dueDate: today } })}>
              <Plus size={16} /> Add task
            </button>
          </div>
        </div>
      </div>

      <div className="tool-content today-content">
        <div className="today-quickadd panel">
          <Sparkles size={18} className="today-spark" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
            }}
            placeholder="Add a task for today — try “revise notes at 6pm high priority”"
            aria-label="Add a task for today"
          />
          <button className="btn btn-primary btn-sm" onClick={submit} disabled={!text.trim()}>
            <Plus size={15} /> Add
          </button>
        </div>
        {parsed && (
          <div className="today-parse-hint">
            <strong>{parsed.title || 'Task'}</strong>
            <span>{parsed.dueDate ? prettyDay(parsed.dueDate) : 'Today'}{parsed.dueTime ? `, ${prettyTime(parsed.dueTime)}` : ''}</span>
            <span>{listMap.get(parsed.listId ?? '')?.name ?? 'Inbox'}</span>
            {parsed.priority !== 'none' && <span>{parsed.priority} priority</span>}
            {parsed.repeat !== 'none' && <span>repeats</span>}
          </div>
        )}

        <div className="today-stats">
          <button className="today-stat panel" onClick={() => navigate({ kind: 'smart', id: 'today' })}>
            <span className="today-stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><ListTodo size={18} /></span>
            <div>
              <strong>{todaysTasks.length}</strong>
              <span>tasks left today</span>
            </div>
          </button>
          <button className="today-stat panel" onClick={() => navigate({ kind: 'habits' })}>
            <span className="today-stat-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><Repeat2 size={18} /></span>
            <div>
              <strong>{habitDone}/{todaysHabits.length}</strong>
              <span>habits done</span>
            </div>
          </button>
          <button className="today-stat panel" onClick={() => navigate({ kind: 'focus' })}>
            <span className="today-stat-icon" style={{ background: '#eef4ff', color: '#4f6ef7' }}><Timer size={18} /></span>
            <div>
              <strong>{formatMinLabel(focusMinutes)}</strong>
              <span>focus time</span>
            </div>
          </button>
          <div className="today-progress panel" aria-label={`${doneToday} of ${totalToday} tasks done today`}>
            <div className="today-progress-ring" style={{ background: `conic-gradient(var(--accent) ${progress * 3.6}deg, var(--surface-3) 0deg)` }}>
              <span>{progress}%</span>
            </div>
            <div>
              <strong>Today’s rhythm</strong>
              <span>{doneToday} of {totalToday} done</span>
            </div>
          </div>
        </div>

        <div className="today-grid">
          <section className="panel today-card today-tasks-card">
            <div className="today-card-head">
              <h2><CalendarDays size={16} /> Today’s tasks</h2>
              <button className="link-btn" onClick={() => navigate({ kind: 'smart', id: 'today' })}>All tasks <ArrowRight size={13} /></button>
            </div>
            {todaysTasks.length === 0 ? (
              <p className="today-empty">Nothing left for today. Add a task above or enjoy the space.</p>
            ) : (
              <ul className="today-task-list">
                {todaysTasks.slice(0, 8).map((task) => {
                  const list = listMap.get(task.listId);
                  const overdue = !!task.dueDate && task.dueDate < today;
                  return (
                    <li key={task.id} className="today-task">
                      <button
                        className="today-check"
                        onClick={() => toggleTask(task.id)}
                        aria-label={`Mark ${task.title} done`}
                        title="Mark done"
                      >
                        <Circle size={19} />
                      </button>
                      <button className="today-task-main" onClick={() => openTask(task.id)}>
                        <strong>{task.title}</strong>
                        <span className="today-task-meta">
                          <i className="today-dot" style={{ background: list?.color ?? '#4f6ef7' }} />
                          {list?.name ?? 'Inbox'}
                          {taskTimeLabel(task) && ` · ${overdue ? 'Overdue · ' : ''}${task.dueTime ? prettyTime(task.dueTime) : taskTimeLabel(task)}`}
                          {!task.dueTime && overdue && ' · Overdue'}
                        </span>
                      </button>
                      {task.repeat !== 'none' && <Repeat2 size={14} className="today-repeat" aria-label="Repeats" />}
                    </li>
                  );
                })}
              </ul>
            )}
            {todaysTasks.length > 8 && (
              <button className="today-more" onClick={() => navigate({ kind: 'smart', id: 'today' })}>
                +{todaysTasks.length - 8} more tasks
              </button>
            )}
          </section>

          <div className="today-column">
            <section className="panel today-card">
              <div className="today-card-head">
                <h2><Repeat2 size={16} /> Habits</h2>
                <button className="link-btn" onClick={() => navigate({ kind: 'habits' })}>Open <ChevronRight size={13} /></button>
              </div>
              {todaysHabits.length === 0 ? (
                <p className="today-empty">No habits scheduled today.</p>
              ) : (
                <ul className="today-habit-list">
                  {todaysHabits.slice(0, 6).map((habit) => {
                    const done = isHabitDone(habit, today);
                    return (
                      <li key={habit.id} className={`today-habit ${done ? 'is-done' : ''}`}>
                        <button
                          className="today-habit-btn"
                          onClick={() => toggleHabit(habit.id, today)}
                          aria-label={`${done ? 'Undo' : 'Complete'} ${habit.name}`}
                        >
                          <span className="today-habit-check" style={{ borderColor: habit.color, background: done ? habit.color : 'transparent', color: '#fff' }}>
                            {done && <Check size={13} />}
                          </span>
                          <span className="today-habit-name">{habit.name}</span>
                          <span className="today-habit-detail">{habitDetail(habit)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="panel today-card">
              <div className="today-card-head">
                <h2><Hourglass size={16} /> Next moment</h2>
                <button className="link-btn" onClick={() => navigate({ kind: 'countdown' })}>All <ChevronRight size={13} /></button>
              </div>
              {nextMoment ? (
                <button className="today-moment" onClick={() => navigate({ kind: 'countdown' })}>
                  <span className="today-moment-icon" style={{ background: `${nextMoment.event.color}1c`, color: nextMoment.event.color }}>
                    {nextMoment.event.icon?.trim() ? nextMoment.event.icon : <Hourglass size={18} />}
                  </span>
                  <span className="today-moment-text">
                    <strong>{nextMoment.event.title}</strong>
                    <em>{format(parseKey(nextMoment.info.dateKey), 'EEEE, MMM d')}{nextMoment.event.time ? ` · ${prettyTime(nextMoment.event.time)}` : ''}</em>
                  </span>
                  <span className="today-moment-big" style={{ color: nextMoment.event.color }}>
                    {countdownLabel(nextMoment.event, now).big}
                    <em>{countdownLabel(nextMoment.event, now).small}</em>
                  </span>
                </button>
              ) : (
                <p className="today-empty">No moments ahead. Add one in Countdowns.</p>
              )}
            </section>

            <section className="panel today-card">
              <div className="today-card-head">
                <h2><CalendarDays size={16} /> Today’s events</h2>
                <button className="link-btn" onClick={() => navigate({ kind: 'calendar' })}>Calendar <ChevronRight size={13} /></button>
              </div>
              {dayItems.length === 0 ? (
                <p className="today-empty">No events, classes or sessions today.</p>
              ) : (
                <ul className="today-event-list">
                  {dayItems.map((item) => (
                    <li key={item.id} className="today-event">
                      <span className="today-event-dot" style={{ background: item.color }} />
                      <span className="today-event-main">
                        <strong>{item.title}</strong>
                        <em>{item.timed ? prettyTime(`${String(Math.floor(item.start / 60)).padStart(2, '0')}:${String(item.start % 60).padStart(2, '0')}`) : 'All day'}{item.kind !== 'event' ? ` · ${item.kind}` : ''}</em>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
