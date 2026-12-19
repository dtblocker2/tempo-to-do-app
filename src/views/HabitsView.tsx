import { Fragment, useMemo, useState, type CSSProperties } from 'react';
import { format } from 'date-fns';
import { Check, ChevronLeft, ChevronRight, Flame, Minus, Pencil, Plus, Sparkles, Target, TrendingUp, Trophy, X } from 'lucide-react';
import type { Habit } from '../types';
import { addDaysKey, dateKey, monthMatrix, parseKey, prettyDay, weekStartKey } from '../lib/date';
import {
  goalProgress,
  habitDayLabel,
  habitDurationTarget,
  habitGoalLabel,
  habitKind,
  habitRawValue,
  habitPeriod,
  habitStartKey,
  habitStreak,
  isGoal,
  isGoalLogged,
  isHabitDone,
} from '../lib/habits';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { ListGlyph } from '../components/ListIcon';

const DAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const PERIOD_TITLE: Record<string, string> = { weekly: 'This week', monthly: 'This month', yearly: 'This year' };

export function HabitsView() {
  const { data, toggleHabit, setHabitValue, addHabitProgress } = useStore();
  const { openModal } = useUi();
  const today = dateKey();
  const weekStartsOn = data.settings.weekStartsOn;
  const [weekOffset, setWeekOffset] = useState(0);
  const [focusHabitId, setFocusHabitId] = useState<string | null>(data.habits[0]?.id ?? null);
  const [editCell, setEditCell] = useState<{ habitId: string; key: string } | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);

  const weekStart = weekStartKey(addDaysKey(today, weekOffset * 7), weekStartsOn);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));
  const weekEnd = weekDays[6];
  const habits = data.habits;
  const isCurrentWeek = weekOffset === 0;

  const dailyHabits = useMemo(() => habits.filter((h) => !isGoal(h)), [habits]);
  const goals = useMemo(() => habits.filter((h) => isGoal(h)), [habits]);

  const streaks = useMemo(() => Object.fromEntries(dailyHabits.map((h) => [h.id, habitStreak(h, today)])), [dailyHabits, today]);
  const bestStreak = Math.max(0, ...Object.values(streaks));

  const isScheduledDone = (habit: Habit, key: string): boolean => key <= today && isHabitDone(habit, key);
  const weekCheckins = dailyHabits.reduce(
    (sum, h) => sum + weekDays.filter((k) => k <= today && k >= habitStartKey(h) && h.schedule.includes(parseKey(k).getDay()) && isScheduledDone(h, k)).length,
    0,
  );
  const possibleWeek = dailyHabits.reduce(
    (sum, h) => sum + weekDays.filter((k) => k <= today && k >= habitStartKey(h) && h.schedule.includes(parseKey(k).getDay())).length,
    0,
  );
  const weekRate = possibleWeek === 0 ? 0 : Math.round((weekCheckins / possibleWeek) * 100);

  const monthPrefix = today.slice(0, 7);

  const viewMonthDate = useMemo(() => {
    const base = parseKey(today);
    return new Date(base.getFullYear(), base.getMonth() + monthOffset, 1);
  }, [today, monthOffset]);
  const viewMonthLabel = format(viewMonthDate, 'MMMM yyyy');
  const viewMonthShort = format(viewMonthDate, 'MMMM');
  const monthGridDays = useMemo(() => monthMatrix(viewMonthDate.getFullYear(), viewMonthDate.getMonth(), weekStartsOn), [viewMonthDate, weekStartsOn]);
  const monthDayStats = useMemo(
    () =>
      monthGridDays.map((date) => {
        const key = dateKey(date);
        const inMonth = date.getMonth() === viewMonthDate.getMonth();
        const dow = date.getDay();
        const scheduled = dailyHabits.filter((h) => key >= habitStartKey(h) && h.schedule.includes(dow));
        const done = key > today ? 0 : scheduled.filter((h) => isHabitDone(h, key)).length;
        return { key, date, inMonth, done, scheduled: scheduled.length, future: key > today, isToday: key === today };
      }),
    [monthGridDays, dailyHabits, viewMonthDate, today],
  );
  const viewedMonthDays = monthDayStats.filter((d) => d.inMonth);
  const viewedMonthCheckins = viewedMonthDays.reduce((sum, d) => sum + d.done, 0);
  const viewedActiveDays = viewedMonthDays.filter((d) => !d.future && d.done > 0).length;
  const viewedPerfectDays = viewedMonthDays.filter((d) => !d.future && d.scheduled > 0 && d.done === d.scheduled).length;
  const viewedDaysElapsed = viewedMonthDays.filter((d) => !d.future).length;
  const monthHeatWeekdays = Array.from({ length: 7 }, (_, i) => DAY_SHORT[(weekStartsOn + i) % 7]);

  const currentMonthDays = useMemo(() => {
    const base = parseKey(today);
    return monthMatrix(base.getFullYear(), base.getMonth(), weekStartsOn).filter((d) => dateKey(d) <= today && dateKey(d).slice(0, 7) === monthPrefix);
  }, [today, weekStartsOn, monthPrefix]);
  const currentMonthStats = useMemo(
    () =>
      currentMonthDays.map((date) => {
        const key = dateKey(date);
        const dow = date.getDay();
        const scheduled = dailyHabits.filter((h) => key >= habitStartKey(h) && h.schedule.includes(dow));
        return { scheduled: scheduled.length, done: scheduled.filter((h) => isHabitDone(h, key)).length };
      }),
    [currentMonthDays, dailyHabits],
  );
  const monthPossible = currentMonthStats.reduce((sum, d) => sum + d.scheduled, 0);
  const monthCheckins = currentMonthStats.reduce((sum, d) => sum + d.done, 0);
  const monthRate = monthPossible === 0 ? 0 : Math.min(100, Math.round((monthCheckins / monthPossible) * 100));
  const perfectDays = currentMonthStats.filter((d) => d.scheduled > 0 && d.done === d.scheduled).length;

  const weekDoneFor = (habit: Habit) =>
    weekDays.filter((k) => k <= today && k >= habitStartKey(habit) && habit.schedule.includes(parseKey(k).getDay()) && isHabitDone(habit, k)).length;

  return (
    <div className="tool-page habits-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Habits &amp; goals</h1>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => openModal({ type: 'habit' })}>
              <Plus size={16} /> New habit or goal
            </button>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <div className="kpi-row habits-kpis">
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#fff1e8', color: '#e5733f' }}><Flame size={19} /></span>
            <div><strong>{bestStreak}<em>{bestStreak === 1 ? ' day' : ' days'}</em></strong><span>Best current streak</span></div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><Target size={19} /></span>
            <div><strong>{weekCheckins}<em> / {possibleWeek}</em></strong><span>Habits done this week</span></div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><TrendingUp size={19} /></span>
            <div><strong>{monthRate}<em>%</em></strong><span>Consistency this month</span></div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#f1edff', color: '#7c5cff' }}><Sparkles size={19} /></span>
            <div><strong>{perfectDays}<em>{perfectDays === 1 ? ' day' : ' days'}</em></strong><span>Perfect days this month</span></div>
          </div>
        </div>

        <div className="habits-layout">
          <div className="habits-main">
            <section className="panel habits-tracker">
              <div className="habits-tracker-head">
                <div>
                  <h2>{isCurrentWeek ? 'Daily habits · this week' : `Daily habits · ${prettyDay(weekDays[0])} – ${prettyDay(weekEnd)}`}</h2>
                </div>
                <div className="week-nav">
                  <button className="icon-btn" onClick={() => setWeekOffset((v) => v - 1)} aria-label="Previous week"><ChevronLeft size={18} /></button>
                  {!isCurrentWeek && <button className="btn btn-ghost btn-sm" onClick={() => setWeekOffset(0)}>This week</button>}
                  <button className="icon-btn" onClick={() => setWeekOffset((v) => v + 1)} disabled={isCurrentWeek} aria-label="Next week"><ChevronRight size={18} /></button>
                </div>
              </div>

              {habits.length === 0 ? (
                <div className="habits-empty">
                  <h3>Start with one small habit</h3>
                  
                  <button className="btn btn-primary" onClick={() => openModal({ type: 'habit' })}><Plus size={15} /> Add your first habit</button>
                </div>
              ) : dailyHabits.length === 0 ? (
                <p className="side-empty">No daily habits yet.</p>
              ) : (
                <>
                  <div className="habit-grid-head">
                    <span className="habit-name-col">Habit</span>
                    <div className="habit-days-head">
                      {weekDays.map((key) => {
                        const date = parseKey(key);
                        return (
                          <span key={key} className={key === today ? 'is-today' : ''}>
                            <em>{DAY_SHORT[date.getDay()]}</em>
                            <strong>{date.getDate()}</strong>
                          </span>
                        );
                      })}
                    </div>
                    <span className="habit-total-col">Done</span>
                  </div>

                  {dailyHabits.map((habit) => {
                    const doneThisWeek = weekDoneFor(habit);
                    const streak = streaks[habit.id] ?? 0;
                    const kind = habitKind(habit);
                    const kindText = habitGoalLabel(habit);
                    return (
                      <Fragment key={habit.id}>
                        <div className={`habit-row ${focusHabitId === habit.id ? 'is-focused' : ''}`} onMouseEnter={() => setFocusHabitId(habit.id)}>
                          <div className="habit-name-col">
                            <span className="habit-icon" style={{ background: `${habit.color}1c`, color: habit.color }}>
                              <ListGlyph name={habit.icon} size={18} />
                            </span>
                            <div className="habit-name-text">
                              <strong>{habit.name}</strong>
                              <span>
                                {streak > 0 && <em className="habit-streak"><Flame size={12} /> {streak}-day streak</em>}
                                {kindText && <em className="habit-target">{kindText}</em>}
                              </span>
                            </div>
                            <button className="icon-btn habit-edit" onClick={() => openModal({ type: 'habit', habitId: habit.id })} aria-label={`Edit ${habit.name}`} title="Edit habit">
                              <Pencil size={14} />
                            </button>
                          </div>

                          <div className="habit-days">
                            {weekDays.map((key) => {
                              const dow = parseKey(key).getDay();
                              const beforeStart = key < habitStartKey(habit);
                              const scheduled = !beforeStart && habit.schedule.includes(dow);
                              const future = key > today;
                              const isToday = key === today;
                              const done = !future && scheduled && isHabitDone(habit, key);
                              const failed = !!habit.defaultDone && !beforeStart && habit.log[key] === false;
                              const label = habitDayLabel(habit, key);
                              const editable = scheduled && !future;
                              const isNumeric = kind === 'count' || kind === 'duration';
                              return (
                                <button
                                  key={key}
                                  className={`habit-day ${done ? 'is-done' : ''} ${failed ? 'is-failed' : ''} ${isToday ? 'is-today' : ''} ${future ? 'is-future' : ''} ${!scheduled ? 'is-off' : ''} ${isNumeric ? 'is-numeric' : ''}`}
                                  style={done ? { background: habit.color, borderColor: habit.color } : { borderColor: isToday ? habit.color : undefined, color: habit.color }}
                                  onClick={() => {
                                    if (!editable) return;
                                    if (kind === 'duration' && !habit.unit) {
                                      setEditCell((cur) => (cur && cur.habitId === habit.id && cur.key === key ? null : { habitId: habit.id, key }));
                                      return;
                                    }
                                    if ((kind === 'count' || kind === 'duration') && habit.unit) {
                                      const current = habitRawValue(habit, key);
                                      const val = window.prompt(`How many ${habit.unit} did you do?`, current > 0 ? String(current) : '');
                                      if (val === null) return;
                                      const num = parseFloat(val);
                                      if (isNaN(num) || num < 0) return;
                                      setHabitValue(habit.id, key, num === 0 ? null : num);
                                      return;
                                    }
                                    toggleHabit(habit.id, key);
                                  }}
                                  disabled={!editable}
                                  aria-label={`${habit.name} on ${prettyDay(key)}: ${done ? 'done' : failed ? 'marked as missed' : 'not done'}`}
                                  aria-pressed={done}
                                  title={
                                    !scheduled
                                      ? 'Not scheduled'
                                      : future
                                        ? prettyDay(key)
                                        : kind === 'count'
                                          ? habit.unit
                                            ? `${prettyDay(key)} · ${habitRawValue(habit, key)} ${habit.unit} of ${habit.countTarget ?? 1} ${habit.unit} done. Tap to enter amount.`
                                            : `${prettyDay(key)} · ${habitRawValue(habit, key)} of ${habit.countTarget ?? 1} done. Tap to add one.`
                                          : kind === 'duration'
                                            ? habit.unit
                                              ? `${prettyDay(key)} · ${habitRawValue(habit, key)} ${habit.unit} of ${habitDurationTarget(habit)} ${habit.unit} done. Tap to enter amount.`
                                              : `${prettyDay(key)} · ${habitRawValue(habit, key)} of ${habitDurationTarget(habit)} min. Tap to edit minutes.`
                                            : habit.defaultDone
                                              ? `${prettyDay(key)} · ${failed ? 'Marked as missed. Tap to mark done.' : 'Done by default. Tap to mark as missed.'}`
                                              : `${prettyDay(key)} · ${done ? 'Done. Tap to undo.' : 'Not done. Tap to complete.'}`
                                  }
                                >
                                  {kind === 'check'
                                    ? done
                                      ? <Check size={17} strokeWidth={3} />
                                      : failed
                                        ? <X size={15} strokeWidth={3} />
                                        : !scheduled
                                          ? <i />
                                          : null
                                    : label || (!scheduled ? <i /> : null)}
                                </button>
                              );
                            })}
                          </div>

                          <div className="habit-total-col">
                            <strong>{doneThisWeek}<em>/{habit.target}</em></strong>
                            <span className="habit-mini-bar"><i style={{ width: `${Math.min(100, (doneThisWeek / Math.max(1, habit.target)) * 100)}%`, background: habit.color }} /></span>
                          </div>
                        </div>

                        {editCell && editCell.habitId === habit.id && (
                          <div className="habit-duration-edit">
                            <div className="hde-head">
                              <span><ListGlyph name={habit.icon} size={15} /> <strong>{habit.name}</strong> · {prettyDay(editCell.key, { weekday: true })}</span>
                              <button className="icon-btn" onClick={() => setEditCell(null)} aria-label="Close minute editor"><X size={15} /></button>
                            </div>
                            <div className="hde-body">
                              <span className="hde-value">{habitRawValue(habit, editCell.key)}<em> / {habitDurationTarget(habit)} min</em></span>
                              {[5, 10, 15, 30].map((n) => (
                                <button key={n} className="btn btn-soft btn-sm" onClick={() => addHabitProgress(habit.id, editCell.key, n)}>+{n}m</button>
                              ))}
                              <button className="btn btn-ghost btn-sm" onClick={() => addHabitProgress(habit.id, editCell.key, -5)} disabled={habitRawValue(habit, editCell.key) <= 0}><Minus size={13} /> 5m</button>
                              <button className="btn btn-ghost btn-sm" onClick={() => setHabitValue(habit.id, editCell.key, null)} disabled={habitRawValue(habit, editCell.key) <= 0}>Reset</button>
                              <button className="btn btn-primary btn-sm" onClick={() => setEditCell(null)}>Done</button>
                            </div>
                          </div>
                        )}
                      </Fragment>
                    );
                  })}
                </>
              )}
            </section>

            {goals.length > 0 && (
              <section className="panel habits-goals">
                <div className="habits-tracker-head">
                  <div>
                    <h2>Goals</h2>
                  </div>
                  <span className="settings-badge"><Trophy size={13} /> {goals.length} {goals.length === 1 ? 'goal' : 'goals'}</span>
                </div>
                <div className="goal-grid">
                  {goals.map((goal) => {
                    const progress = goalProgress(goal, today);
                    const todayLogged = isGoalLogged(goal, today);
                    const pct = Math.min(100, Math.round((progress.done / Math.max(1, progress.target)) * 100));
                    const reached = progress.done >= progress.target;
                    return (
                      <div key={goal.id} className={`goal-card ${reached ? 'is-done' : ''}`} style={{ '--goal-color': goal.color } as CSSProperties}>
                        <div className="goal-head">
                          <span className="habit-icon" style={{ background: `${goal.color}1c`, color: goal.color }}><ListGlyph name={goal.icon} size={17} /></span>
                          <div>
                            <strong>{goal.name}</strong>
                            <span>{PERIOD_TITLE[habitPeriod(goal)]} · {progress.done} of {progress.target} done</span>
                          </div>
                          <button className="icon-btn" onClick={() => openModal({ type: 'habit', habitId: goal.id })} aria-label={`Edit ${goal.name}`} title="Edit goal"><Pencil size={14} /></button>
                        </div>
                        <div className="goal-bar"><i style={{ width: `${pct}%`, background: goal.color }} /></div>
                        <div className="goal-foot">
                          <span>{reached ? 'Goal reached' : `${progress.target - progress.done} to go this ${habitPeriod(goal).replace('ly', '')}`}</span>
                          <button className={`btn btn-sm ${todayLogged ? 'btn-ghost' : 'btn-soft'}`} onClick={() => toggleHabit(goal.id, today)}>
                            {todayLogged ? 'Undo today' : 'Log today +1'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <aside className="habits-side">
            <section className="panel heat-card">
              <div className="side-head">
                <h3>Monthly rhythm</h3>
                <span className="side-muted">{viewedActiveDays} active {viewedActiveDays === 1 ? 'day' : 'days'}</span>
              </div>
              <div className="month-heat-nav">
                <button className="icon-btn" onClick={() => setMonthOffset((v) => v - 1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
                <strong>{viewMonthLabel}</strong>
                <button className="icon-btn" onClick={() => setMonthOffset((v) => Math.min(0, v + 1))} disabled={monthOffset >= 0} aria-label="Next month"><ChevronRight size={16} /></button>
                {monthOffset !== 0 && <button className="btn btn-ghost btn-sm" onClick={() => setMonthOffset(0)}>This month</button>}
              </div>
              <div className="heat-weekdays heat-weekdays-month">
                {monthHeatWeekdays.map((label, i) => <span key={`${label}-${i}`}>{label}</span>)}
              </div>
              <div className="heat-grid month-heat-grid">
                {monthDayStats.map((d) => {
                  if (!d.inMonth) return <span key={d.key} className="heat-cell is-outside" aria-hidden="true" />;
                  const ratio = d.scheduled === 0 ? 0 : d.done / d.scheduled;
                  const style = d.future
                    ? undefined
                    : {
                        background: ratio === 0 ? 'var(--surface-3)' : `color-mix(in srgb, var(--accent) ${Math.round(22 + ratio * 78)}%, var(--surface))`,
                        color: d.future ? 'var(--text-3)' : ratio > 0.55 ? '#fff' : 'var(--text-2)',
                      };
                  return (
                    <span
                      key={d.key}
                      className={`heat-cell heat-cell-day ${d.isToday ? 'is-today' : ''} ${d.future ? 'is-future' : ''} ${d.scheduled === 0 ? 'is-rest' : ''}`}
                      style={style}
                      title={d.future ? prettyDay(d.key) : d.scheduled === 0 ? `${prettyDay(d.key)}: rest day` : `${prettyDay(d.key)}: ${d.done} of ${d.scheduled} habits`}
                    >
                      {d.date.getDate()}
                    </span>
                  );
                })}
              </div>
              <div className="heat-legend"><span>Less</span><i /><i /><i /><i /><i /><span>More</span></div>
              <div className="heat-stats month-heat-stats">
                <div><strong>{viewedMonthCheckins}</strong><span>Check-ins in {viewMonthShort}</span></div>
                <div><strong>{viewedActiveDays}<em>/{viewedDaysElapsed}</em></strong><span>Days with a check-in</span></div>
                <div><strong>{viewedPerfectDays}</strong><span>Perfect days</span></div>
              </div>
            </section>

            <section className="panel habits-tip-card">
              <span className="tip-mark"><Sparkles size={16} /></span>
              <h3>Make it easy to begin</h3>
              
              <div className="tip-progress">
                <span>This week’s daily habits</span>
                <strong>{weekCheckins} of {possibleWeek || 0}</strong>
                <div className="tip-bar"><i style={{ width: `${Math.min(100, weekRate)}%` }} /></div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
