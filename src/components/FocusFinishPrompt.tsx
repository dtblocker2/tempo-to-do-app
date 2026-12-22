import { useEffect, useState } from 'react';
import { Check, Clock, Play, Timer, X } from 'lucide-react';
import { dateKey } from '../lib/date';
import { FOCUS_FINISHED_EVENT, type FocusFinishedDetail } from '../lib/focusFinish';
import { useStore } from '../lib/store';
import { getTimer, setTimerTask, startExtraFocus, startTimer, switchTimerMode, type TimerDurations } from '../lib/timer';
import { useUi } from '../lib/ui';
import { Modal } from './Modal';

/**
 * Opens when a Pomodoro ends or a flow session is saved. It links the session
 * back to the task and asks what to do next: mark the task done, start the next
 * due task, or add 5 more minutes.
 */
export function FocusFinishPrompt() {
  const { data, toggleTask, notify } = useStore();
  const { navigate } = useUi();
  const [info, setInfo] = useState<(FocusFinishedDetail & { id: number }) | null>(null);

  useEffect(() => {
    const onFinished = (event: Event) => {
      const detail = (event as CustomEvent<FocusFinishedDetail>).detail;
      if (!detail) return;
      setInfo({ ...detail, id: Date.now() });
    };
    window.addEventListener(FOCUS_FINISHED_EVENT, onFinished);
    return () => window.removeEventListener(FOCUS_FINISHED_EVENT, onFinished);
  }, []);

  if (!info) return null;

  const today = dateKey();
  const task = info.taskId ? data.tasks.find((t) => t.id === info.taskId) : undefined;
  const activeTask = task && !task.completed && !task.wontDo ? task : undefined;
  const openTasks = data.tasks
    .filter((t) => !t.completed && !t.wontDo && !!t.dueDate && t.id !== info.taskId)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') || a.order - b.order);
  const dueTask = openTasks.find((t) => !!t.dueDate && t.dueDate <= today);
  const nextTask = dueTask ?? openTasks[0] ?? null;
  const isFlow = info.kind === 'stopwatch';

  const durations: TimerDurations = {
    focus: Math.max(1, data.settings.focusMinutes) * 60,
    short: Math.max(1, data.settings.shortBreak) * 60,
    long: Math.max(1, data.settings.longBreak) * 60,
  };

  const markDone = () => {
    if (!activeTask) return;
    toggleTask(activeTask.id);
    notify(`Marked done: ${activeTask.title}`, 'success');
    setInfo(null);
  };

  const startNext = () => {
    if (!nextTask) return;
    const kind = isFlow ? 'stopwatch' : 'focus';
    const cur = getTimer();
    const same = cur.running && cur.taskId === nextTask.id && cur.mode === kind;
    if (!same) {
      switchTimerMode(kind, durations);
      setTimerTask(nextTask.id);
      startTimer(durations);
    }
    notify(`${isFlow ? 'Flow time' : 'Pomodoro'} started for “${nextTask.title}”`, 'success');
    setInfo(null);
    navigate({ kind: 'focus' });
  };

  const addFive = () => {
    if (isFlow) {
      switchTimerMode('stopwatch', durations);
      if (info.taskId) setTimerTask(info.taskId);
      startTimer(durations);
    } else {
      startExtraFocus(5, info.taskId ?? null);
    }
    notify('5 more minutes', 'success');
    setInfo(null);
    navigate({ kind: 'focus' });
  };

  return (
    <Modal
      title={isFlow ? 'Flow session saved' : 'Session complete'}
      subtitle={`${info.minutes} ${info.minutes === 1 ? 'minute' : 'minutes'} of focus recorded${task ? ` for “${task.title}”` : ''}. What next?`}
      onClose={() => setInfo(null)}
      size="sm"
      className="focus-finish-prompt"
    >
      <div className="focus-finish-body">
        {activeTask && (
          <button type="button" className="btn btn-primary focus-finish-choice" onClick={markDone}>
            <Check size={16} />
            <span>
              <strong>Mark task done</strong>
              <em>{activeTask.title}</em>
            </span>
          </button>
        )}
        {nextTask && (
          <button type="button" className="btn btn-soft focus-finish-choice" onClick={startNext}>
            <Play size={16} />
            <span>
              <strong>Start next due task</strong>
              <em>{nextTask.title}</em>
            </span>
          </button>
        )}
        <button type="button" className="btn btn-soft focus-finish-choice" onClick={addFive}>
          {isFlow ? <Play size={16} /> : <Timer size={16} />}
          <span>
            <strong>{isFlow ? 'Flow 5 more minutes' : 'Add 5 minutes'}</strong>
            <em>{activeTask ? `Keep focusing on “${activeTask.title}”` : 'Keep the timer going'}</em>
          </span>
        </button>
        <div className="focus-finish-foot">
          <button type="button" className="btn btn-ghost" onClick={() => setInfo(null)}>
            <X size={15} /> Not now
          </button>
          <span className="focus-finish-tip"><Clock size={12} /> Time is saved to your focus history.</span>
        </div>
      </div>
    </Modal>
  );
}
