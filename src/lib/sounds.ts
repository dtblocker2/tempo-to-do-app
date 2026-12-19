/**
 * Small set of reminder and timer sounds made with the Web Audio API.
 * No sound files are needed, so the app stays small and works offline.
 */

export type SoundId = 'soft' | 'chime' | 'bell' | 'digital' | 'marimba' | 'arcade' | 'silent';

export interface SoundOption {
  id: SoundId;
  label: string;
  hint: string;
}

export const SOUND_OPTIONS: SoundOption[] = [
  { id: 'soft', label: 'Soft notes', hint: 'Two gentle notes' },
  { id: 'chime', label: 'Chime', hint: 'Three rising notes' },
  { id: 'bell', label: 'Bell', hint: 'Long ringing bell' },
  { id: 'digital', label: 'Digital', hint: 'Short beeps' },
  { id: 'marimba', label: 'Marimba', hint: 'Warm wooden pattern' },
  { id: 'arcade', label: 'Arcade', hint: 'Retro game blip' },
  { id: 'silent', label: 'Silent', hint: 'No sound' },
];

export const DEFAULT_REMINDER_SOUND: SoundId = 'soft';
export const DEFAULT_TIMER_SOUND: SoundId = 'chime';

interface Note {
  freq: number;
  at: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  sweepTo?: number;
}

const NOTES: Record<SoundId, Note[]> = {
  soft: [
    { freq: 880, at: 0, dur: 0.2, gain: 0.12 },
    { freq: 660, at: 0.22, dur: 0.22, gain: 0.12 },
  ],
  chime: [
    { freq: 523.25, at: 0, dur: 0.6, gain: 0.13 },
    { freq: 659.25, at: 0.18, dur: 0.6, gain: 0.13 },
    { freq: 783.99, at: 0.36, dur: 0.6, gain: 0.13 },
  ],
  bell: [
    { freq: 987.77, at: 0, dur: 1.25, gain: 0.14 },
    { freq: 1975.53, at: 0, dur: 0.75, gain: 0.05 },
    { freq: 2637.02, at: 0, dur: 0.45, gain: 0.025 },
  ],
  digital: [
    { freq: 1046.5, at: 0, dur: 0.1, type: 'square', gain: 0.05 },
    { freq: 1318.51, at: 0.14, dur: 0.12, type: 'square', gain: 0.05 },
    { freq: 1567.98, at: 0.3, dur: 0.16, type: 'square', gain: 0.05 },
  ],
  marimba: [
    { freq: 523.25, at: 0, dur: 0.24, gain: 0.14 },
    { freq: 659.25, at: 0.12, dur: 0.24, gain: 0.13 },
    { freq: 587.33, at: 0.24, dur: 0.24, gain: 0.12 },
    { freq: 783.99, at: 0.36, dur: 0.4, gain: 0.12 },
  ],
  arcade: [
    { freq: 392, at: 0, dur: 0.12, type: 'square', gain: 0.05, sweepTo: 784 },
    { freq: 659.25, at: 0.16, dur: 0.12, type: 'square', gain: 0.05 },
    { freq: 987.77, at: 0.32, dur: 0.2, type: 'square', gain: 0.05 },
  ],
  silent: [],
};

export function isSoundId(value: unknown): value is SoundId {
  return typeof value === 'string' && value in NOTES;
}

export function normalizeSound(value: unknown, fallback: SoundId = DEFAULT_REMINDER_SOUND): SoundId {
  return isSoundId(value) ? value : fallback;
}

/** Sound for a list reminder: the list sound when set, otherwise the global reminder sound. */
export function resolveReminderSound(listSound: unknown, globalSound: unknown): SoundId {
  if (isSoundId(listSound)) return listSound;
  return normalizeSound(globalSound, DEFAULT_REMINDER_SOUND);
}

/** Play one of the built-in sounds. Unknown or silent ids play nothing. */
export function playSound(sound: unknown): void {
  if (!isSoundId(sound) || sound === 'silent') return;
  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const now = ctx.currentTime;
    let end = 0;
    NOTES[sound].forEach((note) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const level = note.gain ?? 0.12;
      const startAt = now + note.at;
      const stopAt = startAt + note.dur;
      osc.type = note.type ?? 'sine';
      osc.frequency.setValueAtTime(note.freq, startAt);
      if (note.sweepTo) osc.frequency.exponentialRampToValueAtTime(note.sweepTo, stopAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(level, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(stopAt + 0.02);
      end = Math.max(end, note.at + note.dur);
    });
    window.setTimeout(() => void ctx.close().catch(() => undefined), (end + 0.4) * 1000);
  } catch {
    // Sound is optional.
  }
}
