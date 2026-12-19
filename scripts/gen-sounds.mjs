// Writes the built-in Tempo sounds as small WAV files in Android res/raw.
// The same notes are used by src/lib/sounds.ts for in-app playback.
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 22050;
const NOTES = {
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

function render(notes) {
  const end = Math.max(0.4, ...notes.map((n) => n.at + n.dur + 0.15));
  const length = Math.ceil(end * RATE);
  const samples = new Float32Array(length);
  for (const note of notes) {
    const start = Math.floor(note.at * RATE);
    const count = Math.floor(note.dur * RATE);
    const level = note.gain ?? 0.12;
    let phase = 0;
    for (let i = 0; i < count && start + i < length; i++) {
      const t = i / RATE;
      const progress = i / count;
      const freq = note.sweepTo ? note.freq * Math.pow(note.sweepTo / note.freq, progress) : note.freq;
      phase += (2 * Math.PI * freq) / RATE;
      const wave = note.type === 'square' ? (Math.sin(phase) >= 0 ? 1 : -1) : Math.sin(phase);
      const attack = Math.min(1, t / 0.02);
      const release = Math.max(0, 1 - progress);
      samples[start + i] += wave * level * 0.35 * attack * release * release;
    }
  }
  return samples;
}

function toWav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const outDir = 'android/app/src/main/res/raw';
mkdirSync(outDir, { recursive: true });
for (const [id, notes] of Object.entries(NOTES)) {
  const file = `${outDir}/sound_${id}.wav`;
  writeFileSync(file, toWav(render(notes)));
  console.log('wrote', file);
}
