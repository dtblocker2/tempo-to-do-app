import { useMemo, useState } from 'react';
import { CalendarCheck, CheckCircle2, Clock, Flame, ListTodo, PiggyBank, Repeat2, Timer, TrendingUp, UserCheck, Wallet, X } from 'lucide-react';
import type { Habit, Priority } from '../types';
import { classStats } from '../lib/classes';
import { addDaysKey, dateKey, monthMatrix, parseKey, prettyDay, weekStartKey } from '../lib/date';
import { goalHistory, goalProgress, goalTarget, habitPeriod, habitStartKey, habitStreak, isGoal, isHabitDone } from '../lib/habits';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../lib/store';
import { choreListIdSet, choreTaskIdSet, isChoreSession } from '../lib/chores';
import { isOverdue, PRIORITY_COLOR, PRIORITY_LABEL } from '../lib/tasks';
import { ListGlyph } from '../components/ListIcon';

const PRIORITY_KEYS: Priority[] = ['high', 'medium', 'low', 'none'];

const formatMinutes = (min: number): string => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`);

const formatMoney = (value: number): string =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function StatsView() {
  const { data } = useStore();
  const today = dateKey();
  const choreListIds = useMemo(() => choreListIdSet(data.lists), [data.lists]);
  const choreTaskIds = useMemo(() => choreTaskIdSet(data.lists, data.tasks), [data.lists, data.tasks]);
  // Chores are optional. Leave them out of every statistic. They still show on the calendar timeline.
  const tasks = useMemo(() => data.tasks.filter((t) => !choreTaskIds.has(t.id)), [data.tasks, choreTaskIds]);
  const sessions = useMemo(() => data.focusSessions.filter((s) => !isChoreSession(s, choreTaskIds)), [data.focusSessions, choreTaskIds]);

  const dayKeys = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 6)), [today]);
  const lastWeekKeys = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 13)), [today]);

  const completedByDay = useMemo(
    () => dayKeys.map((key) => tasks.filter((t) => t.completed && t.completedAt && dateKey(new Date(t.completedAt)) === key).length),
    [dayKeys, tasks],
  );
  const focusByDay = useMemo(
    () => dayKeys.map((key) => sessions.filter((s) => dateKey(new Date(s.endedAt)) === key).reduce((sum, s) => sum + s.minutes, 0)),
    [dayKeys, sessions],
  );
  const focusSessionsWeek = useMemo(
    () => sessions.filter((s) => dayKeys.includes(dateKey(new Date(s.endedAt)))).length,
    [sessions, dayKeys],
  );

  const weekCompleted = completedByDay.reduce((a, b) => a + b, 0);
  const prevCompleted = tasks.filter((t) => t.completed && t.completedAt && lastWeekKeys.includes(dateKey(new Date(t.completedAt)))).length;
  const delta = weekCompleted - prevCompleted;
  const weekFocus = focusByDay.reduce((a, b) => a + b, 0);
  const dailyHabits = data.habits.filter((h) => !isGoal(h) && !h.paused);
  const goals = data.habits.filter((h) => isGoal(h) && !h.paused);
  const weeklyGoals = goals.filter((g) => habitPeriod(g) === 'weekly');
  const monthlyGoals = goals.filter((g) => habitPeriod(g) === 'monthly');
  const yearlyGoals = goals.filter((g) => habitPeriod(g) === 'yearly');
  const weekHabitCheckins = dailyHabits.reduce(
    (sum, h) => sum + dayKeys.filter((k) => k <= today && h.schedule.includes(parseKey(k).getDay()) && isHabitDone(h, k)).length,
    0,
  );
  const bestStreak = Math.max(0, ...dailyHabits.map((h) => habitStreak(h, today)));
  const openTasks = tasks.filter((t) => !t.completed).length;
  const doneTotal = tasks.filter((t) => t.completed).length;
  const completionRate = tasks.length === 0 ? 0 : Math.round((doneTotal / tasks.length) * 100);
  const maxCompleted = Math.max(1, ...completedByDay);
  const maxFocus = Math.max(30, ...focusByDay);

  const listStats = data.lists.filter((list) => !list.chore).map((list) => {
    const all = tasks.filter((t) => t.listId === list.id);
    const done = all.filter((t) => t.completed).length;
    return { list, total: all.length, done, pct: all.length ? Math.round((done / all.length) * 100) : 0 };
  });

  const priorityCounts = PRIORITY_KEYS.map((p) => ({ p, count: tasks.filter((t) => !t.completed && t.priority === p).length }));
  const priorityTotal = priorityCounts.reduce((sum, x) => sum + x.count, 0);
  let acc = 0;
  const donutSegments = priorityCounts
    .filter((x) => x.count > 0)
    .map((x) => {
      const start = acc;
      acc += (x.count / Math.max(1, priorityTotal)) * 360;
      return `${PRIORITY_COLOR[x.p]} ${start}deg ${acc}deg`;
    })
    .join(', ');

  const recentDone = useMemo(
    () => tasks.filter((t) => t.completed && t.completedAt).sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')).slice(0, 5),
    [tasks],
  );

  const ratedDone = tasks.filter((t) => t.completed && t.completedAt && t.dueDate);
  const onTime = ratedDone.filter((t) => dateKey(new Date(t.completedAt!)) <= t.dueDate!).length;
  const lateDone = ratedDone.length - onTime;
  const onTimeRate = ratedDone.length === 0 ? 0 : Math.round((onTime / ratedDone.length) * 100);
  const overdueCount = tasks.filter((t) => !t.completed && isOverdue(t, today)).length;

  const focusDays = useMemo(() => new Set(sessions.map((s) => dateKey(new Date(s.endedAt)))), [sessions]);
  let focusStreak = 0;
  {
    let cursor = focusDays.has(today) ? today : addDaysKey(today, -1);
    while (focusDays.has(cursor) && focusStreak < 3650) {
      focusStreak += 1;
      cursor = addDaysKey(cursor, -1);
    }
  }
  const focusSessionsAll = sessions.length;
  const focusMinutesAll = sessions.reduce((sum, s) => sum + s.minutes, 0);
  const avgFocus = focusSessionsAll === 0 ? 0 : Math.round(focusMinutesAll / focusSessionsAll);

  const weekStartsOn = data.settings.weekStartsOn;
  const weekdayOrder = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
  const weekdayWindowStart = addDaysKey(today, -55);
  const weekdayCounts = weekdayOrder.map((dow) => ({
    dow,
    label: WEEKDAY_SHORT[dow],
    count: tasks.filter((t) => {
      if (!t.completed || !t.completedAt) return false;
      const d = new Date(t.completedAt);
      const key = dateKey(d);
      return key >= weekdayWindowStart && key <= today && d.getDay() === dow;
    }).length,
  }));
  const weekdayWindowTotal = weekdayCounts.reduce((sum, x) => sum + x.count, 0);
  const maxWeekdayCount = Math.max(1, ...weekdayCounts.map((x) => x.count));
  const bestWeekday = [...weekdayCounts].sort((a, b) => b.count - a.count)[0];

  const habitLast30 = useMemo(() => {
    return data.habits
      .filter((h) => !isGoal(h))
      .map((habit) => {
        let possible = 0;
        let done = 0;
        for (let i = 0; i < 30; i++) {
          const key = addDaysKey(today, -i);
          if (key < habitStartKey(habit)) continue;
          if (!habit.schedule.includes(parseKey(key).getDay())) continue;
          possible += 1;
          if (isHabitDone(habit, key)) done += 1;
        }
        return { habit, done, possible, rate: possible === 0 ? 0 : Math.min(100, Math.round((done / possible) * 100)), streak: habitStreak(habit, today) };
      })
      .sort((a, b) => b.rate - a.rate || b.done - a.done)
      .slice(0, 4);
  }, [data.habits, today]);

  const monthPrefix = today.slice(0, 7);
  const classStatList = data.classes.map((cls) => ({ cls, stats: classStats(cls, data.classRecords, today) }));
  const attendanceMarked = classStatList.reduce((sum, x) => sum + x.stats.occurred, 0);
  const attendanceAttended = classStatList.reduce((sum, x) => sum + x.stats.attended, 0);
  const attendanceRate = attendanceMarked === 0 ? 0 : Math.round((attendanceAttended / attendanceMarked) * 100);
  const criticalClasses = classStatList.filter((x) => x.stats.critical).length;
  const monthTransactions = data.transactions.filter((t) => t.date.startsWith(monthPrefix));
  const monthIncome = monthTransactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
  const monthSpending = monthTransactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
  const monthNet = monthIncome - monthSpending;
  const wishSaved = data.wishlist.reduce((sum, w) => sum + w.saved, 0);
  const wishTarget = data.wishlist.reduce((sum, w) => sum + w.target, 0);
  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date());

  // Chores: kept as a separate group and never added to the totals above.
  const choreLists = data.lists.filter((l) => l.chore);
  const choreTasks = data.tasks.filter((t) => choreTaskIds.has(t.id));
  const choreWeekDone = choreTasks.filter((t) => t.completed && t.completedAt && dayKeys.includes(dateKey(new Date(t.completedAt)))).length;
  const choreOpen = choreTasks.filter((t) => !t.completed && !t.wontDo).length;
  const choreWeekFocus = data.focusSessions
    .filter((s) => isChoreSession(s, choreTaskIds) && dayKeys.includes(dateKey(new Date(s.endedAt))))
    .reduce((sum, s) => sum + s.minutes, 0);
  const choreListStats = choreLists.map((list) => {
    const all = choreTasks.filter((t) => t.listId === list.id);
    const done = all.filter((t) => t.completed).length;
    return { list, total: all.length, done, pct: all.length ? Math.round((done / all.length) * 100) : 0 };
  });
  const historyEntries = (data.taskHistory ?? []).filter((entry) => {
    if (entry.listId && choreListIds.has(entry.listId)) return false;
    const source = data.tasks.find((t) => t.id === entry.taskId);
    return !(source && choreTaskIds.has(source.id));
  });

  // Heatmap: activity score for the last 12 weeks (tasks done + focus minutes + habit check-ins).
  const heatDays = useMemo(() => Array.from({ length: 84 }, (_, i) => addDaysKey(today, i - 83)), [today]);
  const heatScores = useMemo(
    () =>
      heatDays.map((key) => {
        const done = tasks.filter((t) => t.completed && t.completedAt && dateKey(new Date(t.completedAt)) === key).length;
        const focus = sessions.filter((s) => dateKey(new Date(s.endedAt)) === key).reduce((sum, s) => sum + s.minutes, 0);
        const habits = dailyHabits.reduce((sum, h) => sum + (h.schedule.includes(parseKey(key).getDay()) && isHabitDone(h, key) ? 1 : 0), 0);
        return done * 2 + Math.round(focus / 20) + habits;
      }),
    [heatDays, tasks, sessions, dailyHabits],
  );
  const maxHeat = Math.max(1, ...heatScores);

  // Focus trend for the last 14 days (line chart).
  const focusTrend = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const key = addDaysKey(today, i - 13);
        const min = sessions.filter((s) => dateKey(new Date(s.endedAt)) === key).reduce((sum, s) => sum + s.minutes, 0);
        return { key, min };
      }),
    [today, sessions],
  );
  const maxTrend = Math.max(30, ...focusTrend.map((p) => p.min));
  const trendPoints = focusTrend.map((p, i) => {
    const x = (i / (focusTrend.length - 1)) * 300;
    const y = 100 - (p.min / maxTrend) * 88;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  // ---------- Habit reports (moved from the Habits page) ----------
  const [rhythmMonthOffset, setRhythmMonthOffset] = useState(0);
  const rhythmMonthDate = useMemo(() => {
    const base = parseKey(today);
    return new Date(base.getFullYear(), base.getMonth() + rhythmMonthOffset, 1);
  }, [today, rhythmMonthOffset]);
  const rhythmMonthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(rhythmMonthDate);
  const rhythmMonthDays = useMemo(
    () =>
      monthMatrix(rhythmMonthDate.getFullYear(), rhythmMonthDate.getMonth(), weekStartsOn).map((date) => {
        const key = dateKey(date);
        const inMonth = date.getMonth() === rhythmMonthDate.getMonth();
        const dow = date.getDay();
        const scheduled = dailyHabits.filter((h) => key >= habitStartKey(h) && h.schedule.includes(dow));
        const done = key > today ? 0 : scheduled.filter((h) => isHabitDone(h, key)).length;
        return { key, date, inMonth, done, scheduled: scheduled.length, future: key > today, isToday: key === today };
      }),
    [rhythmMonthDate, dailyHabits, today, weekStartsOn],
  );
  const rhythmInMonth = rhythmMonthDays.filter((d) => d.inMonth);
  const rhythmCheckins = rhythmInMonth.reduce((sum, d) => sum + d.done, 0);
  const rhythmActive = rhythmInMonth.filter((d) => !d.future && d.done > 0).length;
  const rhythmPossible = rhythmInMonth.filter((d) => !d.future).reduce((sum, d) => sum + d.scheduled, 0);
  const rhythmRate = rhythmPossible === 0 ? 0 : Math.min(100, Math.round((rhythmCheckins / rhythmPossible) * 100));

  const [heatHabitId, setHeatHabitId] = useState<string>('');
  const heatHabit = dailyHabits.find((h) => h.id === heatHabitId) ?? dailyHabits[0];
  const [habitMonthOffset, setHabitMonthOffset] = useState(0);
  const habitMonthDate = useMemo(() => {
    const base = parseKey(today);
    return new Date(base.getFullYear(), base.getMonth() + habitMonthOffset, 1);
  }, [today, habitMonthOffset]);
  const habitMonthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(habitMonthDate);
  const habitMonthCells = useMemo(
    () =>
      monthMatrix(habitMonthDate.getFullYear(), habitMonthDate.getMonth(), weekStartsOn).map((date) => {
        const key = dateKey(date);
        const inMonth = date.getMonth() === habitMonthDate.getMonth();
        const dow = date.getDay();
        const scheduled = !!heatHabit && key >= habitStartKey(heatHabit) && heatHabit.schedule.includes(dow);
        return {
          key,
          date,
          inMonth,
          scheduled,
          future: key > today,
          done: scheduled && key <= today && isHabitDone(heatHabit, key),
          isToday: key === today,
        };
      }),
    [habitMonthDate, heatHabit, today, weekStartsOn],
  );
  const habitMonthDone = habitMonthCells.filter((c) => c.inMonth && c.done).length;
  const habitMonthPossible = habitMonthCells.filter((c) => c.inMonth && c.scheduled && !c.future).length;

  const [heatWeekOffset, setHeatWeekOffset] = useState(0);
  const heatWeekStart = weekStartKey(addDaysKey(today, heatWeekOffset * 7), weekStartsOn);
  const heatWeekDays = Array.from({ length: 7 }, (_, i) => addDaysKey(heatWeekStart, i));
  const heatWeekEnd = heatWeekDays[6];
  const heatWeekLabel = `${prettyDay(heatWeekDays[0])} – ${prettyDay(heatWeekEnd, { year: heatWeekDays[0].slice(0, 4) !== heatWeekEnd.slice(0, 4) })}`;
  const heatWeekWeekdays = heatWeekDays.map((key) => parseKey(key).getDate());
  type HabitCellState = 'off' | 'future' | 'done' | 'missed';
  const habitCellState = (habit: Habit, key: string): HabitCellState => {
    const scheduled = key >= habitStartKey(habit) && (habit.schedule.includes(parseKey(key).getDay()) || !!habit.defaultDone);
    if (!scheduled) return 'off';
    if (key > today) return 'future';
    return isHabitDone(habit, key) ? 'done' : 'missed';
  };

  return (
    <div className="tool-page stats-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Statistics</h1>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <div className="kpi-row stats-kpis">
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><CheckCircle2 size={19} /></span>
            <div>
              <strong>{weekCompleted}<em> done</em></strong>
              <span>Completed this week</span>
              <small className={delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : ''}>
                <TrendingUp size={12} /> {delta === 0 ? 'Same as previous 7 days' : `${delta > 0 ? '+' : ''}${delta} vs previous 7 days`}
              </small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><Timer size={19} /></span>
            <div>
              <strong>{formatMinutes(weekFocus)}</strong>
              <span>Focus time this week</span>
              <small>{focusSessionsWeek} {focusSessionsWeek === 1 ? 'session' : 'sessions'} logged</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#fff1e8', color: '#e5733f' }}><Flame size={19} /></span>
            <div>
              <strong>{weekHabitCheckins}<em> check-ins</em></strong>
              <span>Habits this week</span>
              <small>Best current streak: {bestStreak} {bestStreak === 1 ? 'day' : 'days'}</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#f1edff', color: '#7c5cff' }}><ListTodo size={19} /></span>
            <div>
              <strong>{openTasks}<em> open</em></strong>
              <span>Tasks on your plate</span>
              <small>{completionRate}% of all tasks completed</small>
            </div>
          </div>
        </div>

        <div className="kpi-row stats-extra-kpis">
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><CalendarCheck size={19} /></span>
            <div>
              <strong>{onTimeRate}<em>%</em></strong>
              <span>On-time completion</span>
              <small>{ratedDone.length === 0 ? 'No due-dated tasks finished yet' : `${onTime} on time · ${lateDone} late`}</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><TrendingUp size={19} /></span>
            <div>
              <strong>{bestWeekday?.label ?? '—'}</strong>
              <span>Best weekday</span>
              <small>{bestWeekday?.count ?? 0} tasks done in the last 8 weeks</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#fff1e8', color: '#e5733f' }}><Clock size={19} /></span>
            <div>
              <strong>{overdueCount}<em> overdue</em></strong>
              <span>Open tasks past due</span>
              <small>{Math.max(0, openTasks - overdueCount)} open tasks on track</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#f1edff', color: '#7c5cff' }}><Timer size={19} /></span>
            <div>
              <strong>{avgFocus}<em> min</em></strong>
              <span>Average focus session</span>
              <small>{formatMinutes(focusMinutesAll)} across {focusSessionsAll} {focusSessionsAll === 1 ? 'session' : 'sessions'}</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#fff1e8', color: '#e5733f' }}><Flame size={19} /></span>
            <div>
              <strong>{focusStreak}<em> {focusStreak === 1 ? 'day' : 'days'}</em></strong>
              <span>Focus streak</span>
              <small>{focusStreak > 0 ? 'Days in a row with a focus session' : 'Start a focus session today'}</small>
            </div>
          </div>
        </div>

        <div className="stats-highlight-grid">
          <section className="panel chart-card heatmap-card">
            <div className="chart-head">
              <div>
                <h3>Activity heatmap</h3>
                <p>Last 12 weeks · tasks, focus and habits</p>
              </div>
              <span className="chart-total">{heatScores.reduce((a, b) => a + b, 0)}<em> points</em></span>
            </div>
            <div className="heatmap-grid" role="img" aria-label="Daily activity for the last 12 weeks">
              {heatDays.map((key, i) => {
                const score = heatScores[i];
                const level = score === 0 ? 0 : Math.min(4, Math.ceil((score / maxHeat) * 4));
                return <span key={key} className={`heat-cell heat-${level}`} title={`${prettyDay(key)}: ${score} points`} />;
              })}
            </div>
            <div className="heatmap-legend">
              <span>Less</span>
              {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`heat-cell heat-${l}`} />)}
              <span>More</span>
            </div>
          </section>

          <section className="panel chart-card trend-card">
            <div className="chart-head">
              <div>
                <h3>Focus trend</h3>
                <p>Last 14 days</p>
              </div>
              <span className="chart-total">{formatMinutes(focusTrend.reduce((a, b) => a + b.min, 0))}<em> total</em></span>
            </div>
            <div className="line-chart">
              <svg viewBox="0 0 300 110" preserveAspectRatio="none" role="img" aria-label="Focus minutes over the last 14 days">
                <defs>
                  <linearGradient id="focusTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <polyline fill="url(#focusTrendFill)" stroke="none" points={`0,100 ${trendPoints.join(' ')} 300,100`} />
                <polyline fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" points={trendPoints.join(' ')} />
                {focusTrend.map((p, i) => {
                  const x = (i / (focusTrend.length - 1)) * 300;
                  const y = 100 - (p.min / maxTrend) * 88;
                  return <circle key={p.key} cx={x} cy={y} r={p.min > 0 ? 2.6 : 1.6} fill="var(--accent)"><title>{`${prettyDay(p.key)}: ${p.min} min`}</title></circle>;
                })}
              </svg>
              <div className="line-chart-axis">
                <span>{prettyDay(focusTrend[0].key)}</span>
                <span>Today</span>
              </div>
            </div>
          </section>
        </div>

        {dailyHabits.length > 0 && (
          <div className="stats-habit-grid">
            <section className="panel chart-card habit-month-rhythm">
              <div className="chart-head">
                <div>
                  <h3>Monthly rhythm</h3>
                  <p>All habits combined · {rhythmCheckins} check-ins · {rhythmRate}% consistency · {rhythmActive} active {rhythmActive === 1 ? 'day' : 'days'}</p>
                </div>
                <div className="habit-heat-nav">
                  <button className="icon-btn" onClick={() => setRhythmMonthOffset((v) => v - 1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
                  <strong>{rhythmMonthLabel}</strong>
                  <button className="icon-btn" onClick={() => setRhythmMonthOffset((v) => Math.min(0, v + 1))} disabled={rhythmMonthOffset >= 0} aria-label="Next month"><ChevronRight size={16} /></button>
                </div>
              </div>
              <div className="heat-weekdays heat-weekdays-month">
                {Array.from({ length: 7 }, (_, i) => DAY_SHORT[(weekStartsOn + i) % 7]).map((label, i) => <span key={`${label}-${i}`}>{label}</span>)}
              </div>
              <div className="heat-grid month-heat-grid">
                {rhythmMonthDays.map((d) => {
                  if (!d.inMonth) return <span key={d.key} className="heat-cell is-outside" aria-hidden="true" />;
                  const ratio = d.scheduled === 0 ? 0 : d.done / d.scheduled;
                  const style = d.future
                    ? undefined
                    : {
                        background: ratio === 0 ? 'var(--surface-3)' : `color-mix(in srgb, var(--accent) ${Math.round(22 + ratio * 78)}%, var(--surface))`,
                        color: ratio > 0.55 ? '#fff' : 'var(--text-2)',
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
            </section>

            <section className="panel chart-card habit-one-month">
              <div className="chart-head">
                <div>
                  <h3>Habit heatmap</h3>
                  <p>Monthly view of one habit · {habitMonthDone} of {habitMonthPossible} done</p>
                </div>
                <div className="habit-heat-controls">
                  <select className="field habit-heat-select" value={heatHabit?.id ?? ''} onChange={(e) => setHeatHabitId(e.target.value)} aria-label="Choose a habit">
                    {dailyHabits.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                  </select>
                  <div className="habit-heat-nav">
                    <button className="icon-btn" onClick={() => setHabitMonthOffset((v) => v - 1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
                    <strong>{habitMonthLabel}</strong>
                    <button className="icon-btn" onClick={() => setHabitMonthOffset((v) => Math.min(0, v + 1))} disabled={habitMonthOffset >= 0} aria-label="Next month"><ChevronRight size={16} /></button>
                  </div>
                </div>
              </div>
              <div className="heat-weekdays heat-weekdays-month">
                {Array.from({ length: 7 }, (_, i) => DAY_SHORT[(weekStartsOn + i) % 7]).map((label, i) => <span key={`${label}-${i}`}>{label}</span>)}
              </div>
              <div className="heat-grid month-heat-grid">
                {habitMonthCells.map((c) => {
                  if (!c.inMonth) return <span key={c.key} className="habit-heat-cell is-outside" aria-hidden="true" />;
                  const state: HabitCellState = !c.scheduled ? 'off' : c.future ? 'future' : c.done ? 'done' : 'missed';
                  return (
                    <span
                      key={c.key}
                      className={`habit-heat-cell is-${state} ${c.isToday ? 'is-today' : ''}`}
                      style={state === 'done' && heatHabit ? { background: heatHabit.color, borderColor: heatHabit.color } : undefined}
                      title={state === 'off' ? `${prettyDay(c.key)}: not scheduled` : state === 'future' ? prettyDay(c.key) : state === 'done' ? `${prettyDay(c.key)}: done` : `${prettyDay(c.key)}: not done`}
                    >
                      {state === 'done' ? <CheckCircle2 size={12} /> : state === 'missed' ? <X size={12} /> : c.date.getDate()}
                    </span>
                  );
                })}
              </div>
              <div className="habit-heat-legend">
                <span><i className="habit-heat-cell is-off" /> Not scheduled</span>
                <span><i className="habit-heat-cell is-missed" /> Not done</span>
                <span><i className="habit-heat-cell is-done" style={{ background: heatHabit?.color }} /> Done</span>
              </div>
            </section>

            <section className="panel chart-card habit-week-heat">
              <div className="chart-head">
                <div>
                  <h3>Weekly heatmap</h3>
                  <p>All habits · {heatWeekLabel}</p>
                </div>
                <div className="habit-heat-nav">
                  <button className="icon-btn" onClick={() => setHeatWeekOffset((v) => v - 1)} aria-label="Previous week"><ChevronLeft size={16} /></button>
                  {heatWeekOffset !== 0 && <button className="btn btn-ghost btn-sm" onClick={() => setHeatWeekOffset(0)}>This week</button>}
                  <button className="icon-btn" onClick={() => setHeatWeekOffset((v) => Math.min(0, v + 1))} disabled={heatWeekOffset >= 0} aria-label="Next week"><ChevronRight size={16} /></button>
                </div>
              </div>
              <div className="habit-week-grid">
                <div className="habit-week-head habit-week-name">Habit</div>
                {heatWeekDays.map((key, i) => {
                  const date = parseKey(key);
                  return (
                    <div key={key} className={`habit-week-head ${key === today ? 'is-today' : ''}`}>
                      <em>{WEEKDAY_SHORT[date.getDay()].slice(0, 2)}</em>
                      <strong>{heatWeekWeekdays[i]}</strong>
                    </div>
                  );
                })}
                {dailyHabits.map((habit) => (
                  <div key={habit.id} className="habit-week-row">
                    <div className="habit-week-name">
                      <span className="habit-insight-icon" style={{ background: `${habit.color}1c`, color: habit.color }}><ListGlyph name={habit.icon} size={13} /></span>
                      <strong>{habit.name}</strong>
                    </div>
                    {heatWeekDays.map((key) => {
                      const state = habitCellState(habit, key);
                      return (
                        <span
                          key={key}
                          className={`habit-heat-cell is-${state}`}
                          style={state === 'done' ? { background: habit.color, borderColor: habit.color } : undefined}
                          title={state === 'off' ? `${prettyDay(key)}: habit does not occur` : state === 'future' ? prettyDay(key) : state === 'done' ? `${prettyDay(key)}: done` : `${prettyDay(key)}: not done`}
                        >
                          {state === 'done' ? <CheckCircle2 size={12} /> : state === 'missed' ? <X size={12} /> : ''}
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="habit-heat-legend">
                <span><i className="habit-heat-cell is-off" /> Did not occur</span>
                <span><i className="habit-heat-cell is-missed" /> Incomplete</span>
                <span><i className="habit-heat-cell is-done" /> Completed</span>
              </div>
            </section>
          </div>
        )}

        {goals.length > 0 && (
          <div className="stats-goal-grid">
            {([
              { period: 'weekly' as const, title: 'Weekly goals', hint: 'Current week and up to 8 weeks since creation', list: weeklyGoals },
              { period: 'monthly' as const, title: 'Monthly goals', hint: 'Current month and up to 6 months since creation', list: monthlyGoals },
              { period: 'yearly' as const, title: 'Yearly goals', hint: 'Current year and up to 4 years since creation', list: yearlyGoals },
            ])
              .filter((block) => block.list.length > 0)
              .map((block) => {
                const historyCount = block.period === 'yearly' ? 4 : block.period === 'monthly' ? 6 : 8;
                return (
                  <section key={block.period} className="panel chart-card goal-stats-card">
                    <div className="chart-head">
                      <div>
                        <h3>{block.title}</h3>
                        <p>{block.hint}</p>
                      </div>
                      <span className="chart-total">{block.list.length}<em> {block.list.length === 1 ? 'goal' : 'goals'}</em></span>
                    </div>
                    <div className="goal-stats-list">
                      {block.list.map((goal) => {
                        const now = goalProgress(goal, today);
                        const history = goalHistory(goal, today, historyCount);
                        const pct = Math.min(100, Math.round((now.done / goalTarget(goal)) * 100));
                        return (
                          <div key={goal.id} className="goal-stat-row">
                            <div className="goal-stat-top">
                              <span className="habit-insight-icon" style={{ background: `${goal.color}1c`, color: goal.color }}><ListGlyph name={goal.icon} size={14} /></span>
                              <div className="goal-stat-name">
                                <strong>{goal.name}</strong>
                                <span>{now.done} of {now.target} this {habitPeriod(goal).replace('ly', '')}{goal.unit ? ` · ${goal.unit}` : ''}</span>
                              </div>
                              <em>{now.done >= now.target ? 'Done' : `${pct}%`}</em>
                            </div>
                            <div className="habit-insight-bar goal-stat-bar"><i style={{ width: `${pct}%`, background: goal.color }} /></div>
                            <div className="goal-stat-history" aria-label={`${goal.name} history`}>
                              {history.map((point) => (
                                <div key={point.from} className={`goal-history-col ${point.current ? 'is-current' : ''}`} title={`${point.label}: ${point.done} of ${point.target}`}>
                                  <div className="goal-history-track">
                                    <i style={{ height: `${Math.max(6, point.pct)}%`, background: goal.color, opacity: point.done >= point.target ? 1 : 0.45 }} />
                                  </div>
                                  <span>{point.label}</span>
                                  <em>{point.done}/{point.target}</em>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
          </div>
        )}

        <div className="stats-charts">
          <section className="panel chart-card">
            <div className="chart-head">
              <div>
                <h3>Tasks completed</h3>
                <p>Last seven days</p>
              </div>
              <span className="chart-total">{weekCompleted}<em> total</em></span>
            </div>
            <div className="bar-chart" role="img" aria-label={`Tasks completed in the last seven days: ${completedByDay.join(', ')}`}>
              {dayKeys.map((key, i) => {
                const value = completedByDay[i];
                const d = parseKey(key);
                return (
                  <div key={key} className={`bar-col ${key === today ? 'is-today' : ''}`} title={`${prettyDay(key)}: ${value} completed`}>
                    <span className="bar-value">{value > 0 ? value : ''}</span>
                    <div className="bar-track">
                      <div className={`bar-fill bar-fill-done ${value === 0 ? 'is-zero' : ''}`} style={{ height: value === 0 ? 4 : `${Math.max(10, (value / maxCompleted) * 100)}%` }} />
                    </div>
                    <span className="bar-label">{new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d)}</span>
                    <span className="bar-date">{formatDay(d)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel chart-card">
            <div className="chart-head">
              <div>
                <h3>Focus minutes</h3>
                <p>Last seven days</p>
              </div>
              <span className="chart-total">{formatMinutes(weekFocus)}<em> total</em></span>
            </div>
            <div className="bar-chart" role="img" aria-label={`Focus minutes in the last seven days: ${focusByDay.join(', ')}`}>
              {dayKeys.map((key, i) => {
                const value = focusByDay[i];
                const d = parseKey(key);
                return (
                  <div key={key} className={`bar-col ${key === today ? 'is-today' : ''}`} title={`${prettyDay(key)}: ${value} focus minutes`}>
                    <span className="bar-value">{value > 0 ? value : ''}</span>
                    <div className="bar-track">
                      <div className={`bar-fill bar-fill-focus ${value === 0 ? 'is-zero' : ''}`} style={{ height: value === 0 ? 4 : `${Math.max(10, (value / maxFocus) * 100)}%` }} />
                    </div>
                    <span className="bar-label">{new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d)}</span>
                    <span className="bar-date">{formatDay(d)}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="stats-insight-grid">
          <section className="panel chart-card">
            <div className="chart-head">
              <div>
                <h3>Completed by weekday</h3>
                <p>Last 8 weeks</p>
              </div>
              <span className="chart-total">{weekdayWindowTotal}<em> total</em></span>
            </div>
            <div className="bar-chart weekday-chart" role="img" aria-label={`Completed tasks by weekday: ${weekdayCounts.map((x) => `${x.label} ${x.count}`).join(', ')}`}>
              {weekdayCounts.map(({ dow, label, count }) => (
                <div key={dow} className={`bar-col ${bestWeekday?.dow === dow && count > 0 ? 'is-today' : ''}`} title={`${label}: ${count} completed`}>
                  <span className="bar-value">{count > 0 ? count : ''}</span>
                  <div className="bar-track">
                    <div className={`bar-fill bar-fill-done ${count === 0 ? 'is-zero' : ''}`} style={{ height: count === 0 ? 4 : `${Math.max(10, (count / maxWeekdayCount) * 100)}%` }} />
                  </div>
                  <span className="bar-label">{label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel chart-card habit-insight-card">
            <div className="chart-head">
              <div>
                <h3>Habit consistency</h3>
                <p>Last 30 days</p>
              </div>
            </div>
            {habitLast30.length === 0 ? (
              <p className="side-empty">No habits yet.</p>
            ) : (
              <div className="habit-insight-list">
                {habitLast30.map(({ habit, done, possible, rate, streak }) => (
                  <div key={habit.id} className="habit-insight-row">
                    <span className="habit-insight-icon" style={{ background: `${habit.color}1c`, color: habit.color }}><ListGlyph name={habit.icon} size={15} /></span>
                    <div className="habit-insight-main">
                      <div><strong>{habit.name}</strong><span>{streak > 0 ? `${streak}-day streak` : `${done} of ${possible} days`}</span></div>
                      <div className="habit-insight-bar"><i style={{ width: `${rate}%`, background: habit.color }} /></div>
                    </div>
                    <em>{rate}%</em>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel chart-card life-snapshot-card">
            <div className="chart-head">
              <div>
                <h3>Life snapshot</h3>
              </div>
            </div>
            <div className="life-snapshot">
              <div className="life-row">
                <span className="life-ic" style={{ background: '#e7f7f0', color: '#0e9f76' }}><UserCheck size={15} /></span>
                <div><strong>Attendance</strong><span>{attendanceMarked === 0 ? 'No classes held yet' : `${attendanceAttended} of ${attendanceMarked} classes attended${criticalClasses > 0 ? ` · ${criticalClasses} critical` : ''}`}</span></div>
                <em>{attendanceMarked === 0 ? '—' : `${attendanceRate}%`}</em>
              </div>
              <div className="life-row">
                <span className="life-ic" style={{ background: '#fff1e8', color: '#e5733f' }}><ListTodo size={15} /></span>
                <div><strong>Diary &amp; goals</strong><span>{data.diaries.length} {data.diaries.length === 1 ? 'entry' : 'entries'} · {data.habits.filter((h) => isGoal(h)).length} {data.habits.filter((h) => isGoal(h)).length === 1 ? 'goal' : 'goals'} · {data.loans.filter((l) => !l.returned).length} items out</span></div>
                <em>{data.diaries.length > 0 ? `${data.diaries.length}` : '—'}</em>
              </div>
              <div className="life-row">
                <span className="life-ic" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><Wallet size={15} /></span>
                <div><strong>Money in {monthName.split(' ')[0]}</strong><span>+{formatMoney(monthIncome)} in · −{formatMoney(monthSpending)} out</span></div>
                <em className={monthNet >= 0 ? 'is-up' : 'is-down'}>{monthNet >= 0 ? '+' : '−'}{formatMoney(Math.abs(monthNet))}</em>
              </div>
              <div className="life-row">
                <span className="life-ic" style={{ background: '#f1edff', color: '#7c5cff' }}><PiggyBank size={15} /></span>
                <div><strong>Wishlist</strong><span>{formatMoney(wishSaved)} saved of {formatMoney(wishTarget)} goal</span></div>
                <em>{wishTarget > 0 ? Math.round((wishSaved / wishTarget) * 100) : 0}%</em>
              </div>
              <div className="life-wish-bar"><i style={{ width: `${wishTarget > 0 ? Math.min(100, Math.round((wishSaved / wishTarget) * 100)) : 0}%` }} /></div>
            </div>
          </section>
        </div>

        {historyEntries.length > 0 && (
          <section className="panel chart-card task-history-card">
            <div className="chart-head">
              <div>
                <h3>Task history</h3>
                <p>Completed, skipped, moved and won’t do actions</p>
              </div>
              <span className="chart-total">{historyEntries.length}<em> events</em></span>
            </div>
            <ul className="task-history-list">
              {historyEntries.slice(0, 12).map((entry) => (
                <li key={entry.id}>
                  <span className={`task-history-tag is-${entry.action}`}>
                    {entry.action === 'wontdo' ? 'Won’t do' : entry.action}
                  </span>
                  <div>
                    <strong>{entry.title}</strong>
                    <span>
                      {entry.detail ? `${entry.detail} · ` : ''}
                      {new Date(entry.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {choreLists.length > 0 && (
          <section className="panel chart-card chore-stats-card">
            <div className="chart-head">
              <div>
                <h3>Chores</h3>
                <p>Optional tasks · kept separate and not counted in any statistic on this page</p>
              </div>
              <span className="chart-total">{choreWeekDone}<em> done this week</em></span>
            </div>
            <div className="chore-stats-summary">
              <div><strong>{choreOpen}</strong><span>open chores</span></div>
              <div><strong>{choreWeekDone}</strong><span>done this week</span></div>
              <div><strong>{formatMinutes(choreWeekFocus)}</strong><span>chore focus time this week</span></div>
            </div>
            <div className="list-progress-rows">
              {choreListStats.map(({ list, total, done, pct }) => (
                <div key={list.id} className="list-progress-row">
                  <span className="list-progress-icon" style={{ background: `${list.color}1c`, color: list.color }}><ListGlyph name={list.icon} size={15} /></span>
                  <div className="list-progress-main">
                    <div className="list-progress-top">
                      <strong>{list.name}</strong>
                      <span>{total === 0 ? 'No chores yet' : `${done} of ${total} done · ${pct}%`}</span>
                    </div>
                    <div className="list-progress-bar"><i style={{ width: `${pct}%`, background: list.color }} /></div>
                  </div>
                </div>
              ))}
            </div>
            <p className="chore-stats-note">Chore completions and chore focus sessions are left out of the totals above. Timed chores and their recorded focus time still show on the calendar timeline.</p>
          </section>
        )}

        <div className="stats-bottom">
          <section className="panel list-progress-card">
            <div className="chart-head">
              <div>
                <h3>Progress by list</h3>
              </div>
            </div>
            <div className="list-progress-rows">
              {listStats.map(({ list, total, done, pct }) => (
                <div key={list.id} className="list-progress-row">
                  <span className="list-progress-icon" style={{ background: `${list.color}1c`, color: list.color }}><ListGlyph name={list.icon} size={15} /></span>
                  <div className="list-progress-main">
                    <div className="list-progress-top">
                      <strong>{list.name}</strong>
                      <span>{total === 0 ? 'No tasks yet' : `${done} of ${total} done · ${pct}%`}</span>
                    </div>
                    <div className="list-progress-bar"><i style={{ width: `${pct}%`, background: list.color }} /></div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel priority-mix-card">
            <div className="chart-head">
              <div>
                <h3>Open tasks by priority</h3>
              </div>
            </div>
            <div className="priority-mix">
              <div
                className="donut"
                style={{ background: priorityTotal > 0 ? `conic-gradient(${donutSegments})` : 'var(--surface-3)' }}
                role="img"
                aria-label={`Open tasks by priority: ${priorityCounts.map((x) => `${PRIORITY_LABEL[x.p]} ${x.count}`).join(', ')}`}
              >
                <div className="donut-hole">
                  <strong>{priorityTotal}</strong>
                  <span>open</span>
                </div>
              </div>
              <ul className="donut-legend">
                {priorityCounts.map(({ p, count }) => (
                  <li key={p}>
                    <span className="legend-dot" style={{ background: PRIORITY_COLOR[p] }} />
                    <span className="legend-name">{PRIORITY_LABEL[p]}</span>
                    <strong>{count}</strong>
                    <em>{priorityTotal ? Math.round((count / priorityTotal) * 100) : 0}%</em>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="panel recent-done-card">
            <div className="chart-head">
              <div>
                <h3>Recently finished</h3>
              </div>
              <Repeat2 size={17} className="chart-deco" />
            </div>
            {recentDone.length === 0 ? (
              <p className="side-empty">Nothing completed yet.</p>
            ) : (
              <ul className="recent-done-list">
                {recentDone.map((task) => {
                  const list = data.lists.find((l) => l.id === task.listId);
                  return (
                    <li key={task.id}>
                      <span className="recent-check"><CheckCircle2 size={15} /></span>
                      <div>
                        <strong>{task.title}</strong>
                        <span>{list?.name} · {task.completedAt ? prettyDay(dateKey(new Date(task.completedAt))) : ''}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function formatDay(d: Date): string {
  return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }).format(d);
}
