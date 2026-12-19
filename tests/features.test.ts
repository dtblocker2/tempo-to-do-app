import assert from 'node:assert/strict';
import { buildBackup, parseBackup } from '../src/lib/backup';
import { alarmChannelId, buildAndroidNotifications, reminderChannelId } from '../src/lib/android';
import { dateKey } from '../src/lib/date';
import { parseTaskInput } from '../src/lib/nlp';
import { createSeedData } from '../src/lib/seed';
import { nextRepeatDateKey, repeatSummary } from '../src/lib/tasks';
import { buildTimerNotification } from '../src/lib/android';
import type { AppData, Task } from '../src/types';

// Every N days / weeks and skipping missed repeats.
assert.equal(nextRepeatDateKey('daily', '2026-06-01', 3, '2026-06-01'), '2026-06-04');
// Missed three days: the next task must land in the future, not in the past.
assert.equal(nextRepeatDateKey('daily', '2026-06-01', 1, '2026-06-10'), '2026-06-11');
assert.equal(nextRepeatDateKey('weekly', '2026-06-01', 2, '2026-06-01'), '2026-06-15');
assert.equal(nextRepeatDateKey('weekdays', '2026-06-05', 1, '2026-06-05'), '2026-06-08');
assert.equal(repeatSummary('daily', 3), 'Every 3 days');
assert.equal(repeatSummary('weekly', 1), 'Every week');
console.log('ok - repeat dates: every N days, missed repeats and labels');

// Smart input reads “every 3 days”.
const lists = [{ id: 'inbox', name: 'Inbox', color: '#64748b', icon: 'Inbox', background: 'mist', members: [] }];
const parsed = parseTaskInput('water plants every 3 days', lists, new Date(2026, 5, 10, 12));
assert.equal(parsed.repeat, 'daily');
assert.equal(parsed.repeatEvery, 3);
assert.equal(parsed.title, 'water plants');
console.log('ok - quick add: “every 3 days” sets a repeat interval');

// Each reminder sound has its own channel, and the list sound wins over the global sound.
assert.equal(reminderChannelId('bell'), 'tempo-reminders-bell');
assert.equal(alarmChannelId('marimba'), 'tempo-alarms-marimba');
const seed = createSeedData();
const data: AppData = {
  ...seed,
  lists: [
    { ...seed.lists[0], id: 'inbox', reminderSound: 'bell' },
    { ...seed.lists[0], id: 'work', reminderSound: undefined },
  ],
  tasks: [
    {
      id: 't1', title: 'Call home', notes: '', listId: 'inbox', completed: false, dueDate: dateKey(new Date(Date.now() + 86_400_000)),
      dueTime: '10:00', priority: 'none', tags: [], subtasks: [], attachments: [], comments: [], assignees: [],
      reminders: [10], repeat: 'none', constantReminder: false, createdAt: new Date().toISOString(), order: 1,
    } as Task,
    {
      id: 't2', title: 'Send report', notes: '', listId: 'work', completed: false, dueDate: dateKey(new Date(Date.now() + 86_400_000)),
      dueTime: '11:00', priority: 'none', tags: [], subtasks: [], attachments: [], comments: [], assignees: [],
      reminders: [0], repeat: 'none', constantReminder: false, createdAt: new Date().toISOString(), order: 2,
    } as Task,
  ],
  settings: { ...seed.settings, reminderSound: 'chime', timerSound: 'arcade', dailyReminderOn: false },
};
const planned = buildAndroidNotifications(data, { mode: 'focus', running: true, endAt: Date.now() + 600_000, remaining: 600, elapsed: 0, runStartedAt: Date.now(), segments: [], taskId: null, cycle: 0, sessionStart: null });
const bell = planned.find((n) => n.extra?.taskId === 't1');
const chime = planned.find((n) => n.extra?.taskId === 't2');
assert.equal(bell?.channelId, 'tempo-reminders-bell');
assert.equal(bell?.sound, 'sound_bell');
assert.equal(chime?.channelId, 'tempo-reminders-chime');
const alarm = planned.find((n) => n.extra?.focus);
assert.equal(alarm?.channelId, 'tempo-alarms-arcade');
assert.equal(alarm?.sound, 'sound_arcade');
console.log('ok - Android notification channels follow list, global and timer sounds');

// Backups wrap the workspace and read both new envelopes and plain exports.
const envelope = buildBackup(data);
assert.equal(parseBackup(JSON.parse(JSON.stringify(envelope)))?.tasks.length, 2);
assert.equal(parseBackup(data)?.lists.length, data.lists.length);
assert.equal(parseBackup({ hello: 'world' }), null);
console.log('ok - backup envelope and plain export import');

// Timer notification still reports running state (unchanged behaviour).
assert.ok(buildTimerNotification({ mode: 'focus', running: true, endAt: Date.now() + 60_000, remaining: 60, elapsed: 0, runStartedAt: null }, { focus: 25, short: 5, long: 15 })?.countdown);
console.log('ok - timer notification info still builds');

console.log('feature checks passed.');
