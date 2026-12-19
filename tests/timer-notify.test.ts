import assert from 'node:assert/strict';
import { buildTimerNotification } from '../src/lib/android';
import { MIN_WORK_MS, buildFocusResult, finishBreak, finishDiscardedFocus, finishFocusSession, getTimer, workElapsedMs, type TimerState } from '../src/lib/timer';

const durations = { focus: 25, short: 5, long: 15 };
const now = 1_800_000_000_000;

function timer(partial: Partial<TimerState>): TimerState {
  return {
    mode: 'focus',
    running: false,
    endAt: null,
    remaining: 0,
    elapsed: 0,
    runStartedAt: null,
    sessionStart: null,
    segments: [],
    taskId: null,
    cycle: 0,
    ...partial,
  } as TimerState;
}

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`FAIL - ${name}`);
    throw error;
  }
}

test('idle timer shows no notification', () => {
  assert.equal(buildTimerNotification(timer({}), durations, null, now), null);
  assert.equal(buildTimerNotification(timer({ remaining: 1500 }), durations, null, now), null);
});

test('running focus timer counts down to endAt with the task title', () => {
  const info = buildTimerNotification(
    timer({ mode: 'focus', running: true, endAt: now + 600_000, remaining: 600, taskId: 't1' }),
    durations,
    'Write report',
    now,
  );
  assert.deepEqual(info, {
    title: 'Focus timer',
    text: 'Write report',
    running: true,
    countdown: true,
    endAt: now + 600_000,
  });
});

test('running break timer uses the break name', () => {
  const info = buildTimerNotification(
    timer({ mode: 'short', running: true, endAt: now + 300_000, remaining: 300 }),
    durations,
    null,
    now,
  );
  assert.equal(info?.title, 'Short break');
  assert.equal(info?.running, true);
});

test('paused pomodoro shows the fixed time left', () => {
  const info = buildTimerNotification(timer({ mode: 'focus', remaining: 754 }), durations, null, now);
  assert.deepEqual(info, { title: 'Focus timer', text: 'Paused · 12:34 left', running: false, countdown: false });
});

test('running stopwatch counts up from its elapsed time', () => {
  const info = buildTimerNotification(
    timer({ mode: 'stopwatch', running: true, runStartedAt: now - 30_000, elapsed: 90 }),
    durations,
    null,
    now,
  );
  assert.deepEqual(info, {
    title: 'Flowtime stopwatch',
    text: 'Running · tap to open Tempo',
    running: true,
    countdown: false,
    elapsedMs: 120_000,
  });
});

test('paused stopwatch shows the fixed elapsed time and reset hides it', () => {
  const paused = buildTimerNotification(timer({ mode: 'stopwatch', elapsed: 65 }), durations, null, now);
  assert.equal(paused?.text, 'Paused · 1:05');
  assert.equal(paused?.running, false);
  assert.equal(buildTimerNotification(timer({ mode: 'stopwatch', elapsed: 0 }), durations, null, now), null);
});

test('finish focus moves to a short break and stays paused by default', () => {
  finishFocusSession(false, durations, 4, false);
  const t = getTimer();
  assert.equal(t.mode, 'short');
  assert.equal(t.running, false);
  assert.equal(t.remaining, durations.short);
  assert.equal(t.cycle, 1);
});

test('auto-start runs the earned long break after the last focus session', () => {
  const before = Date.now();
  finishFocusSession(true, durations, 4, true);
  const t = getTimer();
  assert.equal(t.mode, 'long');
  assert.equal(t.running, true);
  assert.equal(t.cycle, 0);
  assert.ok(t.endAt !== null && t.endAt >= before + durations.long * 1000);
});

test('auto-start runs the next focus session when a break ends', () => {
  const before = Date.now();
  finishBreak(durations, true);
  const t = getTimer();
  assert.equal(t.mode, 'focus');
  assert.equal(t.running, true);
  assert.equal(t.remaining, durations.focus);
  assert.ok(t.endAt !== null && t.endAt >= before + durations.focus * 1000);
});

test('discarding a short focus keeps the long-break count and gives a short break', () => {
  finishFocusSession(false, durations, 4, false);
  assert.equal(getTimer().cycle, 1);
  finishDiscardedFocus(durations, false);
  const t = getTimer();
  assert.equal(t.mode, 'short');
  assert.equal(t.running, false);
  assert.equal(t.cycle, 1);
});

test('work time counts only active work and breaks count as zero', () => {
  assert.equal(MIN_WORK_MS, 5 * 60_000);
  assert.equal(workElapsedMs(timer({ mode: 'short', running: true, runStartedAt: now - 60_000 }), now), 0);
  const focus = timer({
    mode: 'focus',
    running: true,
    runStartedAt: now - 60_000,
    endAt: now + 600_000,
    segments: [{ start: now - 300_000, end: now - 240_000 }],
  });
  assert.equal(workElapsedMs(focus, now), 120_000);
  const stopwatch = timer({ mode: 'stopwatch', running: true, runStartedAt: now - 30_000, elapsed: 100 });
  assert.equal(workElapsedMs(stopwatch, now), 130_000);
});

test('focus result keeps work segments and skips empty sessions', () => {
  assert.equal(buildFocusResult(timer({ mode: 'focus' }), now), null);
  const result = buildFocusResult(
    timer({ mode: 'focus', running: true, runStartedAt: now - 180_000, endAt: now + 600_000, taskId: 't1' }),
    now,
  );
  assert.ok(result);
  assert.equal(result?.totalMs, 180_000);
  assert.equal(result?.taskId, 't1');
  assert.equal(result?.segments.length, 1);
});

console.log(`\n${passed} timer notification checks passed.`);
