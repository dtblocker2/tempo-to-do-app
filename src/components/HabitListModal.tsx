import { Pencil, Plus, Trophy } from 'lucide-react';
import type { Habit } from '../types';
import { dateKey } from '../lib/date';
import { goalProgress, habitGoalLabel, habitKind, habitPeriod, isGoal } from '../lib/habits';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { ListGlyph } from './ListIcon';
import { Modal } from './Modal';

const PERIOD_LABEL: Record<string, string> = { weekly: 'Weekly goal', monthly: 'Monthly goal', yearly: 'Yearly goal' };

export function HabitListModal() {
  const { data } = useStore();
  const { closeModal, openModal } = useUi();
  const today = dateKey();
  const habits = data.habits;
  const daily = habits.filter((h) => !isGoal(h) && !h.paused);
  const goals = habits.filter((h) => isGoal(h) && !h.paused);
  const paused = habits.filter((h) => h.paused);

  const summary = (habit: Habit): string => {
    if (isGoal(habit)) {
      const progress = goalProgress(habit, today);
      return `${PERIOD_LABEL[habitPeriod(habit)]} · ${progress.done} of ${progress.target} this ${habitPeriod(habit).replace('ly', '')}`;
    }
    const kind = habitKind(habit);
    const style = kind === 'count' ? 'Count each day' : kind === 'duration' ? 'Duration each day' : 'Single click';
    return `Daily habit · ${style}${habitGoalLabel(habit) ? ` · ${habitGoalLabel(habit)}` : ''}`;
  };

  const row = (habit: Habit) => (
    <div key={habit.id} className="habit-manage-row">
      <span className="habit-icon" style={{ background: `${habit.color}1c`, color: habit.color }}>
        <ListGlyph name={habit.icon} size={16} />
      </span>
      <div className="habit-manage-main">
        <strong>{habit.name}</strong>
        <span>{summary(habit)}</span>
      </div>
      <button
        type="button"
        className="btn btn-soft btn-sm"
        onClick={() => openModal({ type: 'habit', habitId: habit.id })}
        aria-label={`Edit ${habit.name}`}
      >
        <Pencil size={13} /> Edit
      </button>
    </div>
  );

  return (
    <Modal title="All habits & goals" subtitle={`${habits.length} total`} onClose={closeModal} size="md">
      <div className="habit-manage">
        {habits.length === 0 && (
          <div className="habits-empty">
            <h3>No habits or goals yet</h3>
            <button type="button" className="btn btn-primary" onClick={() => openModal({ type: 'habit' })}>
              <Plus size={15} /> Add your first habit
            </button>
          </div>
        )}

        {daily.length > 0 && (
          <section className="habit-manage-section">
            <h3>Daily habits <em>{daily.length}</em></h3>
            <div className="habit-manage-list">{daily.map(row)}</div>
          </section>
        )}

        {goals.length > 0 && (
          <section className="habit-manage-section">
            <h3><Trophy size={13} /> Goals <em>{goals.length}</em></h3>
            <div className="habit-manage-list">{goals.map(row)}</div>
          </section>
        )}

        {paused.length > 0 && (
          <section className="habit-manage-section">
            <h3>Paused <em>{paused.length}</em></h3>
            <div className="habit-manage-list">{paused.map(row)}</div>
          </section>
        )}
      </div>
    </Modal>
  );
}
