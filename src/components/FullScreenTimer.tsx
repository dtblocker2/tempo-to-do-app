import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, X } from 'lucide-react';
import { useStore } from '../lib/store';
import { pauseTimer, pomodoroRemaining, startTimer, stopwatchSeconds, useTimer } from '../lib/timer';

/**
 * Full screen timer for the pomodoro and flow time modes.
 * It uses a black background, flipping digits and a small seconds switch.
 */
export function FullScreenTimer({ onClose }: { onClose: () => void }) {
  const { data } = useStore();
  const timer = useTimer();
  const mode = timer.mode;
  const isStopwatch = mode === 'stopwatch';
  const { focusMinutes, shortBreak, longBreak } = data.settings;
  const durations = {
    focus: Math.max(1, focusMinutes) * 60,
    short: Math.max(1, shortBreak) * 60,
    long: Math.max(1, longBreak) * 60,
  };
  const showSeconds = data.settings.showSeconds !== false;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    // Lock the page behind the timer so the timer cannot scroll.
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [onClose]);

  const total = isStopwatch ? 0 : durations[mode];
  const remaining = pomodoroRemaining(timer, durations, now);
  const elapsed = stopwatchSeconds(timer, now);
  const displaySec = Math.floor(isStopwatch ? elapsed : remaining);
  const hh = String(Math.floor(displaySec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((displaySec % 3600) / 60)).padStart(2, '0');
  const ss = String(displaySec % 60).padStart(2, '0');

  const parts: string[] = [];
  if (displaySec >= 3600 || isStopwatch) parts.push(hh, mm);
  else parts.push(mm);
  if (showSeconds) parts.push(ss);

  const toggle = () => {
    if (timer.running) pauseTimer();
    else startTimer(durations);
  };

  const label = isStopwatch ? 'Flow time' : mode === 'focus' ? 'Pomodoro' : mode === 'short' ? 'Short break' : 'Long break';
  const progress = isStopwatch ? 0 : Math.max(0, Math.min(1, remaining / Math.max(1, total)));

  return createPortal(
    <div className="fs-timer" role="dialog" aria-modal="true" aria-label={`${label} full screen`}>
      <div className="fs-timer-top">
        <button type="button" className="fs-timer-close" onClick={onClose} aria-label="Close full screen timer">
          <X size={20} />
        </button>
      </div>

      <div className="fs-timer-center">
        <span className="fs-timer-label">{label}</span>
        <div className={`fs-timer-digits ${parts.length >= 3 ? 'is-long' : ''}`} aria-live="off">
          {parts.map((part, i) => (
            <span key={i} className="fs-digit-group">
              {i > 0 && <span className="fs-timer-colon">:</span>}
              <span className="fs-digit-pair">
                {part.split('').map((d, j) => (
                  <span key={j} className="fs-digit">
                    <span key={d} className="fs-digit-face">{d}</span>
                  </span>
                ))}
              </span>
            </span>
          ))}
        </div>
        {!isStopwatch && (
          <div className="fs-timer-progress"><span style={{ width: `${progress * 100}%` }} /></div>
        )}
      </div>

      <div className="fs-timer-bottom">
        <button type="button" className="fs-timer-play" onClick={toggle} aria-label={timer.running ? 'Pause' : 'Start'}>
          {timer.running ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}
        </button>
        <span>{timer.running ? 'Tap to pause' : 'Tap to start'}</span>
      </div>
    </div>,
    document.body,
  );
}
