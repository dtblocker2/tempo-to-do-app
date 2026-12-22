import { useEffect, useState } from 'react';
import { BellRing, MapPin, Navigation, Play, Timer, X } from 'lucide-react';
import type { TaskLocation } from '../types';
import { LocationMapModal } from './LocationMapModal';
import { REMINDER_POPUP_EVENT } from '../lib/reminders';
import { useStore } from '../lib/store';
import { getTimer, setTimerTask, startTimer, switchTimerMode, useTimer, type TimerDurations } from '../lib/timer';
import { useUi } from '../lib/ui';
import { Modal } from './Modal';

interface ReminderPopupDetail {
  taskId?: string;
  title: string;
  body: string;
  location?: TaskLocation | null;
  /** True when the popup was opened at relaunch for a timer that is still running. */
  running?: boolean;
}

/**
 * In-app reminder popup. It opens while Tempo is in the foreground and asks
 * whether to start a Pomodoro or flow-time stopwatch for the task. When the
 * task has a place, it also offers the route on maps.
 */
export function ReminderPopup() {
  const { data, notify } = useStore();
  const { navigate } = useUi();
  const [popup, setPopup] = useState<(ReminderPopupDetail & { id: number }) | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const timer = useTimer();

  useEffect(() => {
    const onPopup = (event: Event) => {
      const detail = (event as CustomEvent<ReminderPopupDetail>).detail;
      if (!detail) return;
      setPopup({ ...detail, id: Date.now() });
    };
    window.addEventListener(REMINDER_POPUP_EVENT, onPopup);
    return () => window.removeEventListener(REMINDER_POPUP_EVENT, onPopup);
  }, []);

  if (!popup) return null;

  // Read the fresh task so edits made after the reminder still show.
  const liveTask = popup.taskId ? data.tasks.find((t) => t.id === popup.taskId) : undefined;
  const location = liveTask ? liveTask.location : popup.location;
  const title = liveTask?.title ?? popup.title;
  const runningForTask = !!popup.taskId && timer.running && timer.taskId === popup.taskId && (timer.mode === 'focus' || timer.mode === 'stopwatch');
  const showRunning = !!popup.running || runningForTask;
  const runningFlow = timer.mode === 'stopwatch';

  const start = (kind: 'focus' | 'stopwatch') => {
    const durations: TimerDurations = {
      focus: Math.max(1, data.settings.focusMinutes) * 60,
      short: Math.max(1, data.settings.shortBreak) * 60,
      long: Math.max(1, data.settings.longBreak) * 60,
    };
    const cur = getTimer();
    const sameMode = cur.running && cur.taskId === popup.taskId && ((kind === 'focus' && cur.mode === 'focus') || (kind === 'stopwatch' && cur.mode === 'stopwatch'));
    if (!sameMode) {
      switchTimerMode(kind, durations);
      if (popup.taskId) setTimerTask(popup.taskId);
      startTimer(durations);
      notify(kind === 'focus' ? 'Pomodoro started for this task' : 'Flow time started for this task', 'success');
    } else {
      notify(kind === 'focus' ? 'Pomodoro keeps running for this task' : 'Flow time keeps running for this task', 'success');
    }
    setPopup(null);
    navigate({ kind: 'focus' });
  };

  const goToPlace = () => {
    if (!location) return;
    setMapOpen(true);
  };

  if (mapOpen && location) {
    return <LocationMapModal location={location} onClose={() => setMapOpen(false)} />;
  }

  return (
    <Modal
      title={showRunning ? 'Task in progress' : 'Reminder'}
      subtitle={popup.body}
      onClose={() => setPopup(null)}
      size="sm"
      className="reminder-popup"
    >
      <div className="reminder-popup-body">
        <div className="reminder-popup-task">
          <span className="reminder-popup-bell"><BellRing size={18} /></span>
          <div>
            <strong>{title}</strong>
            {showRunning
              ? <span>{runningFlow ? 'Flow time is running' : 'Pomodoro is running'}</span>
              : liveTask?.dueTime && <span>Due at {liveTask.dueTime}</span>}
          </div>
        </div>

        <section className="reminder-popup-section">
          <h3><Timer size={15} /> {showRunning ? 'Focus is running for this task' : 'Start focus for this task?'}</h3>
          <p>{showRunning ? 'Keep it running, or switch the timer. The task stays linked to the session.' : 'Pick a timer. The task stays linked to the session.'}</p>
          <div className="reminder-popup-choices">
            <button type="button" className="btn btn-primary" onClick={() => start('focus')}>
              <Timer size={16} />
              <span>
                <strong>{showRunning && !runningFlow ? 'Keep Pomodoro' : 'Start Pomodoro'}</strong>
                <em>{Math.max(1, data.settings.focusMinutes)} min focus</em>
              </span>
            </button>
            <button type="button" className="btn btn-soft" onClick={() => start('stopwatch')}>
              <Play size={16} />
              <span>
                <strong>{showRunning && runningFlow ? 'Keep flow time' : 'Start flow time'}</strong>
                <em>Stopwatch</em>
              </span>
            </button>
          </div>
        </section>

        {location && (
          <section className="reminder-popup-section reminder-popup-place">
            <h3><MapPin size={15} /> Go to {location.label}?</h3>
            <p>Do you want Tempo to take you there and show the route on maps?</p>
            <div className="reminder-popup-route">
              <button type="button" className="btn btn-primary" onClick={goToPlace}>
                <Navigation size={15} /> Show on map
              </button>
              <span>{location.lat.toFixed(4)}, {location.lng.toFixed(4)}</span>
            </div>
          </section>
        )}

        <div className="reminder-popup-foot">
          <button type="button" className="btn btn-ghost" onClick={() => setPopup(null)}>
            <X size={15} /> Dismiss
          </button>
        </div>
      </div>
    </Modal>
  );
}
