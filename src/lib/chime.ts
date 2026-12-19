import { DEFAULT_TIMER_SOUND, playSound } from './sounds';

/** Play the chosen timer sound when a focus session or break ends. */
export function playChime(sound?: string): void {
  playSound(sound ?? DEFAULT_TIMER_SOUND);
}
