import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import type { HabitKind, HabitPeriod } from '../types';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { HABIT_ICON_NAMES, LIST_COLORS, ListGlyph } from './ListIcon';
import { Modal } from './Modal';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_LABELS: Record<number, string> = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };

const PERIODS: { id: HabitPeriod; label: string }[] = [
  { id: 'daily', label: 'Daily habit' },
  { id: 'weekly', label: 'Weekly goal' },
  { id: 'monthly', label: 'Monthly goal' },
  { id: 'yearly', label: 'Yearly goal' },
];

const KINDS: { id: HabitKind; label: string; hint: string }[] = [
  { id: 'check', label: 'Single click', hint: 'One tap marks the day done.' },
  { id: 'count', label: 'Count each day', hint: 'Tap to add one. Reaching the count completes the day.' },
  { id: 'duration', label: 'Duration each day', hint: 'Add minutes. Reaching the minimum completes the day.' },
];

export function HabitEditorModal({ habitId, period: initialPeriod }: { habitId?: string; period?: HabitPeriod }) {
  const { data, addHabit, updateHabit, deleteHabit, notify } = useStore();
  const { closeModal } = useUi();
  const existing = habitId ? data.habits.find((h) => h.id === habitId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? 'PersonStanding');
  const [color, setColor] = useState(existing?.color ?? LIST_COLORS[1]);
  const [period, setPeriod] = useState<HabitPeriod>(existing?.period ?? initialPeriod ?? 'daily');
  const [kind, setKind] = useState<HabitKind>(existing?.kind ?? 'check');
  const [target, setTarget] = useState(existing?.target ?? (initialPeriod === 'yearly' ? 12 : initialPeriod === 'monthly' ? 4 : 5));
  const [countTarget, setCountTarget] = useState(existing?.countTarget ?? 3);
  const [durationTarget, setDurationTarget] = useState(existing?.durationTarget ?? 15);
  const [unit, setUnit] = useState(existing?.unit ?? '');
  const [defaultDone, setDefaultDone] = useState(!!existing?.defaultDone);
  const [schedule, setSchedule] = useState<number[]>(existing?.schedule ?? [1, 2, 3, 4, 5, 6, 0]);
  const [paused, setPaused] = useState(!!existing?.paused);

  const isGoal = period !== 'daily';
  const canSave = name.trim().length > 0 && (isGoal || schedule.length > 0);
  const targetMax = period === 'yearly' ? 365 : period === 'monthly' ? 31 : 7;
  const periodWord = period === 'weekly' ? 'week' : period === 'monthly' ? 'month' : period === 'yearly' ? 'year' : 'week';

  const toggleDay = (day: number) => {
    setSchedule((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const changePeriod = (next: HabitPeriod) => {
    setPeriod(next);
    if (next === 'daily') setTarget((t) => Math.min(7, Math.max(1, t)));
    else if (next === 'weekly') setTarget((t) => Math.min(7, Math.max(1, t)));
    else if (next === 'monthly') setTarget((t) => Math.min(31, Math.max(1, t)));
    else setTarget((t) => Math.min(365, Math.max(1, t)));
  };

  const unitText = unit.trim();
  const roundAmount = (value: number, max: number): number => {
    if (!Number.isFinite(value) || value <= 0) return 1;
    if (unitText) return Math.max(0.1, Math.min(max, Math.round(value * 100) / 100));
    return Math.max(1, Math.min(max, Math.round(value)));
  };

  const save = () => {
    if (!canSave) return;
    const payload = {
      name: name.trim(),
      icon,
      color,
      target: Math.max(1, Math.min(targetMax, Math.round(target) || 1)),
      schedule: isGoal ? [1, 2, 3, 4, 5, 6, 0] : [...schedule].sort(),
      period,
      kind,
      countTarget: roundAmount(countTarget, unitText ? 9999 : 99),
      durationTarget: roundAmount(durationTarget, unitText ? 9999 : 600),
      unit: unitText || undefined,
      defaultDone: !isGoal && kind === 'check' ? defaultDone : false,
      paused,
    };
    if (existing) {
      updateHabit(existing.id, payload);
      notify('Habit updated', 'success');
    } else {
      addHabit(payload);
    }
    closeModal();
  };

  const remove = () => {
    if (!existing) return;
    if (!window.confirm(`Delete “${existing.name}”? Its check-in history will be removed.`)) return;
    deleteHabit(existing.id);
    closeModal();
  };

  const previewDetail = isGoal
    ? `${target}× per ${periodWord} · any day`
    : kind === 'count'
      ? `${countTarget}${unitText ? ` ${unitText}` : '×'} a day · ${schedule.length === 7 ? 'Every day' : schedule.length === 0 ? 'Pick a day' : `${schedule.length} days a week`}`
      : kind === 'duration'
        ? `${durationTarget}${unitText ? ` ${unitText}` : ' min'} a day · ${schedule.length === 7 ? 'Every day' : schedule.length === 0 ? 'Pick a day' : `${schedule.length} days a week`}`
        : `${target}× per week${defaultDone ? ' · done by default' : ''} · ${schedule.length === 7 ? 'Every day' : schedule.length === 0 ? 'Pick a day' : `${schedule.length} days a week`}`;

  return (
    <Modal
      title={existing ? 'Edit habit or goal' : 'New habit or goal'}
      onClose={closeModal}
      size="md"
    >
      <div className="habit-editor">
        <div className="habit-preview" style={{ background: `${color}12` }}>
          <span className="habit-icon" style={{ background: `${color}22`, color }}><ListGlyph name={icon} size={20} /></span>
          <div>
            <strong>{name.trim() || 'Your new habit'}</strong>
            <span>{previewDetail}</span>
          </div>
        </div>

        <label className="form-field">
          <span>Name</span>
          <input autoFocus className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Walk after lunch" maxLength={40} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
        </label>

        <div className="form-field">
          <span>Type</span>
          <div className="day-picks habit-period-picks" role="group" aria-label="Habit or goal period">
            {PERIODS.map((p) => (
              <button key={p.id} type="button" className={`day-pick ${period === p.id ? 'is-active' : ''}`} onClick={() => changePeriod(p.id)} aria-pressed={period === p.id}>
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {!isGoal && (
          <div className="form-field">
            <span>How do you record it?</span>
            <div className="day-picks habit-kind-picks" role="group" aria-label="Recording style">
              {KINDS.map((k) => (
                <button key={k.id} type="button" className={`day-pick ${kind === k.id ? 'is-active' : ''}`} onClick={() => setKind(k.id)} aria-pressed={kind === k.id}>
                  {k.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!isGoal && kind === 'check' && (
          <label className="habit-default-toggle">
            <input type="checkbox" checked={defaultDone} onChange={(e) => setDefaultDone(e.target.checked)} />
            <span>
              <strong>Done by default</strong>
            </span>
          </label>
        )}

        <div className="form-row-2">
          <div className="form-field">
            <span>Icon</span>
            <div className="icon-grid icon-grid-compact">
              {HABIT_ICON_NAMES.map((n) => (
                <button key={n} type="button" className={`icon-pick ${icon === n ? 'is-active' : ''}`} onClick={() => setIcon(n)} aria-label={n} title={n}>
                  <ListGlyph name={n} size={17} />
                </button>
              ))}
            </div>
          </div>
          <div className="form-field">
            <span>Colour</span>
            <div className="color-row">
              {LIST_COLORS.map((c) => (
                <button key={c} type="button" className={`color-swatch ${color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`}>
                  {color === c && <Check size={13} strokeWidth={3} />}
                </button>
              ))}
            </div>

            {!isGoal && kind === 'count' && (
              <>
                <span className="form-label-gap">{unitText ? 'Amount per day to complete' : 'Times per day to complete'}</span>
                <div className="target-row">
                  <button type="button" className="step-btn" onClick={() => setCountTarget((t) => Math.max(unitText ? 0.1 : 1, Math.round((t - (unitText ? 0.5 : 1)) * 100) / 100))} aria-label="Decrease count">−</button>
                  {unitText ? (
                    <input
                      type="number"
                      className="field target-input"
                      min={0.1}
                      step={0.1}
                      value={countTarget}
                      onChange={(e) => setCountTarget(Number(e.target.value))}
                      aria-label="Amount per day"
                    />
                  ) : (
                    <strong>{countTarget}<em>× a day</em></strong>
                  )}
                  <button type="button" className="step-btn" onClick={() => setCountTarget((t) => Math.min(9999, Math.round((t + (unitText ? 0.5 : 1)) * 100) / 100))} aria-label="Increase count">+</button>
                  {unitText && <em className="target-unit">{unitText} a day</em>}
                </div>
              </>
            )}

            {!isGoal && kind === 'duration' && (
              <>
                <span className="form-label-gap">{unitText ? 'Amount per day to complete' : 'Minutes per day to complete'}</span>
                <div className="target-row">
                  <button type="button" className="step-btn" onClick={() => setDurationTarget((t) => Math.max(unitText ? 0.1 : 1, Math.round((t - (unitText ? 0.5 : 5)) * 100) / 100))} aria-label="Decrease amount">−</button>
                  {unitText ? (
                    <input
                      type="number"
                      className="field target-input"
                      min={0.1}
                      step={0.1}
                      value={durationTarget}
                      onChange={(e) => setDurationTarget(Number(e.target.value))}
                      aria-label="Amount per day"
                    />
                  ) : (
                    <strong>{durationTarget}<em>min a day</em></strong>
                  )}
                  <button type="button" className="step-btn" onClick={() => setDurationTarget((t) => Math.min(9999, Math.round((t + (unitText ? 0.5 : 5)) * 100) / 100))} aria-label="Increase amount">+</button>
                  {unitText && <em className="target-unit">{unitText} a day</em>}
                </div>
              </>
            )}

            {(isGoal || kind === 'check') && (
              <>
                <span className="form-label-gap">{isGoal ? `Completions per ${periodWord}` : 'Weekly target'}</span>
                <div className="target-row">
                  <button type="button" className="step-btn" onClick={() => setTarget((t) => Math.max(1, t - 1))} aria-label="Decrease target">−</button>
                  <strong>{target}<em>× per {periodWord}</em></strong>
                  <button type="button" className="step-btn" onClick={() => setTarget((t) => Math.min(targetMax, t + 1))} aria-label="Increase target">+</button>
                </div>
              </>
            )}
          </div>
        </div>

        {!isGoal && (kind === 'count' || kind === 'duration') && (
          <label className="form-field">
            <span>Custom unit <em>optional</em></span>
            <input className="field" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. L, km, pages" maxLength={12} />
          </label>
        )}

        {existing && (
          <label className="habit-default-toggle habit-pause-toggle">
            <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} />
            <span>
              <strong>Pause this habit</strong>
              <em>It stays in your records but leaves the daily list until you resume it.</em>
            </span>
          </label>
        )}

        {!isGoal && (
          <div className="form-field">
            <span>Active days</span>
            <div className="day-picks">
              {DAY_ORDER.map((day) => (
                <button key={day} type="button" className={`day-pick ${schedule.includes(day) ? 'is-active' : ''}`} onClick={() => toggleDay(day)} aria-pressed={schedule.includes(day)}>
                  {DAY_LABELS[day]}
                </button>
              ))}
            </div>
            {schedule.length === 0 && <div className="field-hint is-warning">Choose at least one day for this habit.</div>}
          </div>
        )}
      </div>

      <div className="modal-actions-row">
        <div className="modal-actions-left">
          {existing && <button className="btn btn-danger-ghost" onClick={remove}><Trash2 size={15} /> Delete</button>}
        </div>
        <div className="modal-actions-right">
          <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!canSave}>{existing ? 'Save changes' : isGoal ? 'Create goal' : 'Create habit'}</button>
        </div>
      </div>
    </Modal>
  );
}
