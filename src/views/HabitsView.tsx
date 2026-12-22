import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronLeft, ChevronRight, Flame, ListChecks, Pencil, Plus, StickyNote, Trophy, X } from 'lucide-react';
import type { Habit } from '../types';
import { addDaysKey, dateKey, parseKey, prettyDay, weekStartKey } from '../lib/date';
import {
  goalProgress,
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

export function HabitsView() {
  const { data, toggleHabit, setHabitValue, addHabitProgress, updateHabit } = useStore();
  const { openModal } = useUi();
  const today = dateKey();
  const weekStartsOn = data.settings.weekStartsOn;
  const [weekOffset, setWeekOffset] = useState(0);
  const [dayPick, setDayPick] = useState<string | null>(null);
  const [editCell, setEditCell] = useState<{ habitId: string; key: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [noteCell, setNoteCell] = useState<{ habitId: string; key: string } | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [reviewWell, setReviewWell] = useState('');
  const [reviewChange, setReviewChange] = useState('');

  const weekStart = weekStartKey(addDaysKey(today, weekOffset * 7), weekStartsOn);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));
  const isCurrentWeek = weekOffset === 0;
  const selectedDay = dayPick && weekDays.includes(dayPick) ? dayPick : today;
  const habits = data.habits;
  const dailyHabits = useMemo(() => habits.filter((h) => !isGoal(h) && !h.paused), [habits]);
  const weeklyGoals = useMemo(() => habits.filter((h) => habitPeriod(h) === 'weekly' && !h.paused), [habits]);
  const monthlyGoals = useMemo(() => habits.filter((h) => habitPeriod(h) === 'monthly' && !h.paused), [habits]);
  const yearlyGoals = useMemo(() => habits.filter((h) => habitPeriod(h) === 'yearly' && !h.paused), [habits]);
  const pausedHabits = useMemo(() => habits.filter((h) => h.paused), [habits]);

  // Weekly review lives on this device, one note per week.
  const reviewKey = `tempo.review.${weekStart}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(reviewKey) || '{}') as { well?: string; change?: string };
      setReviewWell(saved.well ?? '');
      setReviewChange(saved.change ?? '');
    } catch {
      setReviewWell('');
      setReviewChange('');
    }
  }, [reviewKey]);
  const saveReview = () => {
    try {
      localStorage.setItem(reviewKey, JSON.stringify({ well: reviewWell, change: reviewChange, savedAt: new Date().toISOString() }));
    } catch {
      // ignore
    }
  };

  const dow = parseKey(selectedDay).getDay();
  const dayHabits = dailyHabits.filter((h) => selectedDay >= habitStartKey(h) && h.schedule.includes(dow));
  const isFuture = selectedDay > today;

  // Long press on a habit row opens the exact-number editor.
  const pressTimer = useRef<number | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const cleanupPress = () => {
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
    pressOrigin.current = null;
  };
  const beginPress = (e: React.PointerEvent, habit: Habit, key: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cleanupPress();
    const origin = { x: e.clientX, y: e.clientY };
    pressOrigin.current = origin;
    const kind = habitKind(habit);
    if (kind === 'check') return;
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 700);
      openEditor(habit, key);
    }, 480);
  };
  const movePress = (e: React.PointerEvent) => {
    if (!pressOrigin.current) return;
    if (Math.hypot(e.clientX - pressOrigin.current.x, e.clientY - pressOrigin.current.y) > 12) cleanupPress();
  };
  const openEditor = (habit: Habit, key: string) => {
    setEditCell({ habitId: habit.id, key });
    setEditValue(String(habitRawValue(habit, key)));
  };
  const saveEditor = (habit: Habit) => {
    if (!editCell) return;
    const num = parseFloat(editValue);
    if (Number.isNaN(num) || num < 0) return;
    setHabitValue(habit.id, editCell.key, num === 0 ? null : Math.round(num * 100) / 100);
    setEditCell(null);
  };
  const openNote = (habit: Habit, key: string) => {
    setNoteCell({ habitId: habit.id, key });
    setNoteDraft(habit.notes?.[key] ?? '');
  };
  const saveNote = (habit: Habit) => {
    if (!noteCell) return;
    const next = { ...(habit.notes ?? {}) };
    const text = noteDraft.trim();
    if (text) next[noteCell.key] = text;
    else delete next[noteCell.key];
    updateHabit(habit.id, { notes: Object.keys(next).length > 0 ? next : undefined });
    setNoteCell(null);
  };

  const goalCard = (goal: Habit) => {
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
            <span>{progress.done} of {progress.target} done this {habitPeriod(goal).replace('ly', '')}</span>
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
  };

  return (
    <div className="tool-page habits-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Habits &amp; goals</h1>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-soft" onClick={() => openModal({ type: 'habitList' })}>
              <ListChecks size={16} /> All habits &amp; goals
            </button>
            <button className="btn btn-primary" onClick={() => openModal({ type: 'habit' })}>
              <Plus size={16} /> New habit or goal
            </button>
          </div>
        </div>
      </div>

      <div className="tool-content habits-simple">
        <section className="panel habits-tracker">
          <div className="habits-tracker-head">
            <div>
              <h2>Daily goals</h2>
              <p className="habits-sub">Pick a day to see its habits. Tap to log. Long press a count habit to edit the number.</p>
            </div>
            <div className="week-nav">
              <button className="icon-btn" onClick={() => { setWeekOffset((v) => v - 1); setDayPick(null); }} aria-label="Previous week"><ChevronLeft size={18} /></button>
              {!isCurrentWeek && <button className="btn btn-ghost btn-sm" onClick={() => { setWeekOffset(0); setDayPick(null); }}>This week</button>}
              <button className="icon-btn" onClick={() => { setWeekOffset((v) => v + 1); setDayPick(null); }} disabled={isCurrentWeek} aria-label="Next week"><ChevronRight size={18} /></button>
            </div>
          </div>

          <div className="habit-week-picker" role="tablist" aria-label="Select a day">
            {weekDays.map((key) => {
              const date = parseKey(key);
              const active = key === selectedDay;
              const hasDone = dailyHabits.some((h) => key <= today && h.schedule.includes(date.getDay()) && key >= habitStartKey(h) && isHabitDone(h, key));
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`habit-day-pick ${active ? 'is-active' : ''} ${key === today ? 'is-today' : ''}`}
                  onClick={() => { setDayPick(key); setEditCell(null); }}
                >
                  <em>{DAY_SHORT[date.getDay()]}</em>
                  <strong>{date.getDate()}</strong>
                  {hasDone && <i />}
                </button>
              );
            })}
          </div>

          <div className="habit-day-title">
            <strong>{parseKey(selectedDay).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</strong>
            <span>{dayHabits.length} {dayHabits.length === 1 ? 'habit' : 'habits'}</span>
          </div>

          {habits.length === 0 ? (
            <div className="habits-empty">
              <h3>Start with one small habit</h3>
              <button className="btn btn-primary" onClick={() => openModal({ type: 'habit' })}><Plus size={15} /> Add your first habit</button>
            </div>
          ) : dailyHabits.length === 0 ? (
            <p className="side-empty">No daily habits yet.</p>
          ) : dayHabits.length === 0 ? (
            <p className="side-empty">No habits scheduled for this day.</p>
          ) : (
            <div className="habit-day-list" onPointerMove={movePress} onPointerUp={cleanupPress} onPointerCancel={cleanupPress}>
              {dayHabits.map((habit) => {
                const kind = habitKind(habit);
                const target = kind === 'count' ? (habit.countTarget ?? 3) : kind === 'duration' ? habitDurationTarget(habit) : 1;
                const raw = habitRawValue(habit, selectedDay);
                const done = isHabitDone(habit, selectedDay);
                const failed = !!habit.defaultDone && habit.log[selectedDay] === false;
                const streak = habitStreak(habit, today);
                const unit = habit.unit ?? (kind === 'count' ? 'times' : 'min');
                const editing = editCell?.habitId === habit.id && editCell.key === selectedDay;
                const over = (kind === 'count' || kind === 'duration') && raw > target;
                return (
                  <div key={habit.id} className="habit-day-item-wrap">
                    <div className={`habit-day-item ${done ? 'is-done' : ''} ${failed ? 'is-failed' : ''}`}>
                      <span className="habit-icon" style={{ background: `${habit.color}1c`, color: habit.color }}>
                        <ListGlyph name={habit.icon} size={18} />
                      </span>
                      <div className="habit-day-main">
                        <strong>{habit.name}</strong>
                        <span>
                          {habitGoalLabel(habit) || 'Once a day'}
                          {streak > 0 && <em className="habit-streak"><Flame size={11} /> {streak}d</em>}
                        </span>
                        {habit.notes?.[selectedDay] && <p className="habit-day-note"><StickyNote size={11} /> {habit.notes[selectedDay]}</p>}
                      </div>
                      {kind === 'check' ? (
                        <button
                          type="button"
                          className={`habit-day-check ${done ? 'is-done' : ''}`}
                          style={done ? { background: habit.color, borderColor: habit.color } : { borderColor: habit.color, color: habit.color }}
                          disabled={isFuture}
                          onClick={() => toggleHabit(habit.id, selectedDay)}
                          aria-label={`${habit.name} on ${prettyDay(selectedDay)}: ${done ? 'done' : 'not done'}`}
                          aria-pressed={done}
                        >
                          {failed ? <X size={16} strokeWidth={3} /> : done ? <Check size={16} strokeWidth={3} /> : null}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`habit-value-btn ${done ? 'is-done' : ''} ${over ? 'is-over' : ''}`}
                          style={done ? { background: habit.color, borderColor: habit.color, color: '#fff' } : { borderColor: habit.color, color: habit.color }}
                          disabled={isFuture}
                          onPointerDown={(e) => beginPress(e, habit, selectedDay)}
                          onClick={() => {
                            if (suppressClick.current) return;
                            if (kind === 'count') addHabitProgress(habit.id, selectedDay, 1);
                            else openEditor(habit, selectedDay);
                          }}
                          title={kind === 'count' ? 'Tap to add one. Long press to edit.' : 'Tap or long press to edit the amount.'}
                        >
                          <strong>{raw}</strong><em>/{target}</em>
                          <small>{unit}</small>
                        </button>
                      )}
                      <button className="icon-btn habit-note-btn" onClick={() => (noteCell?.habitId === habit.id && noteCell.key === selectedDay ? setNoteCell(null) : openNote(habit, selectedDay))} aria-label={`Note for ${habit.name} on ${prettyDay(selectedDay)}`} title="Add a note for this day"><StickyNote size={14} /></button>
                      <button className="icon-btn habit-edit" onClick={() => openModal({ type: 'habit', habitId: habit.id })} aria-label={`Edit ${habit.name}`} title="Edit habit"><Pencil size={14} /></button>
                    </div>
                    {noteCell?.habitId === habit.id && noteCell.key === selectedDay && (
                      <div className="habit-note-editor">
                        <span>Note for {prettyDay(selectedDay)}</span>
                        <div className="habit-value-row">
                          <input
                            type="text"
                            maxLength={120}
                            value={noteDraft}
                            autoFocus
                            placeholder="Why was it missed or special?"
                            onChange={(e) => setNoteDraft(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') saveNote(habit); if (e.key === 'Escape') setNoteCell(null); }}
                            aria-label={`Note for ${habit.name}`}
                          />
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => saveNote(habit)}>Save</button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNoteCell(null)}>Cancel</button>
                        </div>
                      </div>
                    )}
                    {editing && (
                      <div className="habit-value-editor">
                        <span>How many {unit} did you do?</span>
                        <div className="habit-value-row">
                          <input
                            type="number"
                            min="0"
                            step={habit.unit ? '0.1' : '1'}
                            value={editValue}
                            autoFocus
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') saveEditor(habit); if (e.key === 'Escape') setEditCell(null); }}
                            aria-label={`Amount for ${habit.name}`}
                          />
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => saveEditor(habit)}>Save</button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setHabitValue(habit.id, selectedDay, null); setEditCell(null); }}>Reset</button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditCell(null)}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {weeklyGoals.length > 0 && (
          <section className="panel habits-goals">
            <div className="habits-tracker-head">
              <div><h2>Weekly goals</h2></div>
              <span className="settings-badge"><Trophy size={13} /> {weeklyGoals.length}</span>
            </div>
            <div className="goal-grid">{weeklyGoals.map(goalCard)}</div>
          </section>
        )}

        {(monthlyGoals.length > 0 || yearlyGoals.length > 0) && (
          <section className="panel habits-goals">
            <div className="habits-tracker-head">
              <div><h2>Monthly goals</h2></div>
              <span className="settings-badge"><Trophy size={13} /> {monthlyGoals.length + yearlyGoals.length}</span>
            </div>
            <div className="goal-grid">{[...monthlyGoals, ...yearlyGoals].map(goalCard)}</div>
          </section>
        )}

        {pausedHabits.length > 0 && (
          <section className="panel habits-paused">
            <div className="habits-tracker-head">
              <div><h2>Paused</h2><p className="habits-sub">These habits are hidden until you resume them.</p></div>
            </div>
            <div className="paused-habit-list">
              {pausedHabits.map((habit) => (
                <div key={habit.id} className="paused-habit-row">
                  <span className="habit-icon" style={{ background: `${habit.color}1c`, color: habit.color }}><ListGlyph name={habit.icon} size={15} /></span>
                  <strong>{habit.name}</strong>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => updateHabit(habit.id, { paused: false })}>Resume</button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="panel habit-review-card">
          <div className="habits-tracker-head">
            <div>
              <h2>Weekly review</h2>
              <p className="habits-sub">Week of {prettyDay(weekStart)}. A short note helps you keep what works.</p>
            </div>
          </div>
          <div className="habit-review-grid">
            <label className="form-field">
              <span>What went well this week?</span>
              <textarea className="field" rows={3} value={reviewWell} onChange={(e) => setReviewWell(e.target.value)} placeholder="Small wins, habits that felt easy…" />
            </label>
            <label className="form-field">
              <span>What will you change next week?</span>
              <textarea className="field" rows={3} value={reviewChange} onChange={(e) => setReviewChange(e.target.value)} placeholder="One change that makes it easier…" />
            </label>
          </div>
          <div className="habit-review-foot">
            <button type="button" className="btn btn-primary btn-sm" onClick={saveReview}><Check size={14} /> Save review</button>
          </div>
        </section>
      </div>
    </div>
  );
}
