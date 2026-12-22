export const FOCUS_FINISHED_EVENT = 'tempo-focus-finished';

export type FocusFinishKind = 'pomodoro' | 'stopwatch';

export interface FocusFinishedDetail {
  taskId?: string | null;
  kind: FocusFinishKind;
  minutes: number;
}

/** Ask the finish prompt to open after a work session was recorded. */
export function announceFocusFinished(detail: FocusFinishedDetail): void {
  if (typeof window === 'undefined') return;
  // Wait one tick, so the prompt has mounted and can hear the event (for example at launch).
  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent<FocusFinishedDetail>(FOCUS_FINISHED_EVENT, { detail }));
  }, 0);
}
