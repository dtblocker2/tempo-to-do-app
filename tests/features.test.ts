import assert from 'node:assert/strict';
import { buildBackup, parseBackup, readBackup } from '../src/lib/backup';
import { pruneTrash, restoreTrashById, taskTrashEntry, withTrashEntries } from '../src/lib/trash';
import { dataHash, normalizeSyncFolder, syncFileUrl, validateSyncUrl } from '../src/lib/sync';
import { alarmChannelId, buildAndroidNotifications, reminderChannelId } from '../src/lib/android';
import { dateKey } from '../src/lib/date';
import { parseTaskInput } from '../src/lib/nlp';
import { APP_VERSION, createSeedData } from '../src/lib/seed';
import { nextRepeatDateKey, nextRepeatForTask, repeatOccurrenceOn, repeatOccurrencesBetween, repeatSummary } from '../src/lib/tasks';
import { buildTimerNotification } from '../src/lib/android';
import { lngLatToWorld, routeUrl, tileUrl, worldToLngLat } from '../src/lib/maps';
import { choreListIdSet, choreTaskIdSet, isChoreList, isChoreSession, isChoreTask } from '../src/lib/chores';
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

// Repeat limits: an end date or a total count stops the next occurrence.
const dailyTask = { repeat: 'daily' as const, repeatEvery: 1, repeatIndex: 1, dueDate: '2026-06-01' };
const limitedByDate = { ...dailyTask, repeatUntil: '2026-06-03' };
assert.equal(nextRepeatForTask(limitedByDate, '2026-06-01', '2026-06-03'), null);
assert.equal(nextRepeatForTask(limitedByDate, '2026-06-01', '2026-06-02')?.date, '2026-06-03');
const limitedByCount = { ...dailyTask, repeatCount: 3 };
assert.equal(nextRepeatForTask({ ...limitedByCount, repeatIndex: 3 }, '2026-06-01', '2026-06-03'), null);
assert.equal(nextRepeatForTask({ ...limitedByCount, repeatIndex: 2 }, '2026-06-01', '2026-06-02')?.date, '2026-06-03');
assert.deepEqual(repeatOccurrencesBetween(limitedByCount, '2026-06-01', '2026-06-10').map((o) => o.date), ['2026-06-01', '2026-06-02', '2026-06-03']);
assert.deepEqual(repeatOccurrencesBetween(limitedByDate, '2026-06-01', '2026-06-10').map((o) => o.date), ['2026-06-01', '2026-06-02', '2026-06-03']);
console.log('ok - repeat limits: end date and repeat count stop new occurrences');

assert.deepEqual(repeatOccurrenceOn({ repeat: 'daily' as const, repeatEvery: 2, repeatIndex: 1, dueDate: '2026-06-01' }, '2026-06-01'), { date: '2026-06-01', index: 1 });
assert.deepEqual(repeatOccurrenceOn({ repeat: 'daily' as const, repeatEvery: 2, repeatIndex: 1, dueDate: '2026-06-01' }, '2026-06-03'), { date: '2026-06-03', index: 2 });
assert.equal(repeatOccurrenceOn({ repeat: 'daily' as const, repeatEvery: 2, repeatIndex: 1, dueDate: '2026-06-01' }, '2026-05-31'), null);
assert.equal(repeatOccurrenceOn({ repeat: 'daily' as const, repeatEvery: 2, repeatIndex: 1, dueDate: '2026-06-01' }, '2026-06-02'), null);
const limitedRepeat = { repeat: 'daily' as const, repeatEvery: 2, repeatIndex: 1, dueDate: '2026-06-01', repeatCount: 2 };
assert.deepEqual(repeatOccurrenceOn(limitedRepeat, '2026-06-03'), { date: '2026-06-03', index: 2 });
assert.equal(repeatOccurrenceOn(limitedRepeat, '2026-06-05'), null);
console.log('ok - repeat occurrence: repeats on due date and later repeat dates only');

// Repeat exceptions: an edited or deleted day leaves the series, but the other days keep their index.
const excepted = { ...dailyTask, repeatExceptions: ['2026-06-02'] };
assert.equal(repeatOccurrenceOn(excepted, '2026-06-02'), null);
assert.deepEqual(repeatOccurrenceOn(excepted, '2026-06-03'), { date: '2026-06-03', index: 3 });
assert.deepEqual(repeatOccurrencesBetween(excepted, '2026-06-01', '2026-06-04').map((o) => o.date), ['2026-06-01', '2026-06-03', '2026-06-04']);
// A series cut by repeatUntil stops before the split date.
const split = { ...dailyTask, repeatUntil: '2026-06-02' };
assert.deepEqual(repeatOccurrencesBetween(split, '2026-06-01', '2026-06-10').map((o) => o.date), ['2026-06-01', '2026-06-02']);
assert.equal(repeatOccurrenceOn(split, '2026-06-03'), null);
console.log('ok - repeat edits: a skipped day stays out and a split series ends early');

// Map picker: world coordinates round-trip, tiles wrap and routes point to the pin.
const world = lngLatToWorld(28.6139, 77.209, 12);
const back = worldToLngLat(world.x, world.y, 12);
assert.ok(Math.abs(back.lat - 28.6139) < 1e-6 && Math.abs(back.lng - 77.209) < 1e-6);
assert.equal(tileUrl(-1, 0, 2), 'https://tile.openstreetmap.org/2/3/0.png');
assert.ok(routeUrl(28.6139, 77.209).includes('destination=28.613900,77.209000'));
console.log('ok - map picker: world coordinates, wrapped tiles and route links');

// Chores: chore lists, chore tasks and their focus sessions stay out of statistics.
const choreSeed = createSeedData();
const choresList = choreSeed.lists.find((l) => l.chore);
assert.ok(choresList, 'seed includes a chore list');
const workList = choreSeed.lists.find((l) => l.id === 'work');
assert.equal(isChoreList(choresList), true);
assert.equal(isChoreList(workList), false);
assert.equal(choreListIdSet(choreSeed.lists).has(choresList!.id), true);
assert.equal(choreListIdSet(choreSeed.lists).has('work'), false);
const choreTask = { ...choreSeed.tasks[0], id: 't-chore', listId: choresList!.id, title: 'Wash the dishes' } as Task;
const choreTaskIds = choreTaskIdSet(choreSeed.lists, [...choreSeed.tasks, choreTask]);
assert.equal(choreTaskIds.has('t-chore'), true);
assert.equal(choreTaskIds.has(choreSeed.tasks[0].id), false);
assert.equal(isChoreTask(choreTask, choreSeed.lists), true);
const nowIso = new Date().toISOString();
assert.equal(isChoreSession({ id: 'f-chore', taskId: 't-chore', minutes: 25, endedAt: nowIso }, choreTaskIds), true);
assert.equal(isChoreSession({ id: 'f-normal', taskId: choreSeed.tasks[0].id, minutes: 25, endedAt: nowIso }, choreTaskIds), false);
assert.equal(isChoreSession({ id: 'f-plain', minutes: 25, endedAt: nowIso }, choreTaskIds), false);
console.log('ok - chores: chore tasks and their focus sessions stay separate from statistics');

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

// A backup from a newer Tempo is refused, so unknown fields never replace your data.
const newer = readBackup({ ...envelope, version: 999 }, APP_VERSION);
assert.equal(newer.status, 'too-new');
assert.equal(newer.status === 'too-new' ? newer.version : 0, 999);
assert.equal(parseBackup({ ...envelope, version: 999 }, APP_VERSION), null);
assert.equal(readBackup({ ...envelope, data: { ...data, version: 999 } }, APP_VERSION).status, 'too-new');
assert.equal(readBackup(envelope, APP_VERSION).status, 'ok');
assert.equal(readBackup({ ...envelope, data: { ...data, lists: [] } }).status, 'invalid');
assert.equal(readBackup({ ...envelope, data: { ...data, tasks: [{ bad: true }] } }).status, 'invalid');
console.log('ok - backup from a newer version is refused safely');

// Trash: old entries drop after 30 days, and a restored task comes back active.
const trashNow = new Date('2026-06-10T12:00:00.000Z');
const deletedTask = { ...data.tasks[0] };
const trashEntry = taskTrashEntry(deletedTask, trashNow);
const oldEntry = { ...trashEntry, id: 'trash-old', deletedAt: '2026-04-01T00:00:00.000Z' };
const trashList = withTrashEntries([oldEntry], [trashEntry], trashNow.getTime());
assert.equal(trashList.length, 1);
assert.equal(trashList[0].id, trashEntry.id);
assert.equal(pruneTrash([oldEntry], trashNow.getTime()).length, 0);
const withDeletedTask: AppData = { ...data, tasks: data.tasks.filter((t) => t.id !== deletedTask.id), trash: trashList };
const restoredData = restoreTrashById(withDeletedTask, trashEntry.id, trashNow.getTime());
assert.equal(restoredData.tasks.some((t) => t.id === deletedTask.id), true);
assert.equal(restoredData.trash?.some((t) => t.id === trashEntry.id), false);
// If the task's list was deleted, it comes back in Inbox.
const orphan = taskTrashEntry({ ...deletedTask, id: 't-orphan', listId: 'gone' }, trashNow);
const orphanRestored = restoreTrashById({ ...data, trash: [orphan] }, orphan.id, trashNow.getTime());
assert.equal(orphanRestored.tasks.find((t) => t.id === 't-orphan')?.listId, 'inbox');
console.log('ok - trash keeps deleted tasks for 30 days and restores them safely');

// Cloud sync helpers: folder links are normalised, and the sync file is a Tempo file.
assert.equal(normalizeSyncFolder(' cloud.example.com/dav/Tempo/ '), 'https://cloud.example.com/dav/Tempo');
assert.equal(syncFileUrl({ url: 'https://cloud.example.com/dav/Tempo/' }), 'https://cloud.example.com/dav/Tempo/tempo-sync.json');
assert.equal(validateSyncUrl(''), 'Paste the link of your WebDAV folder first.');
assert.equal(validateSyncUrl('https://cloud.example.com/dav/Tempo'), null);
assert.notEqual(dataHash(data), dataHash({ ...data, tasks: data.tasks.slice(1) }));
assert.equal(readBackup({ ...envelope, kind: 'sync' }).status, 'ok');
console.log('ok - cloud sync folder links and data fingerprint');

// Timer notification still reports running state (unchanged behaviour).
assert.ok(buildTimerNotification({ mode: 'focus', running: true, endAt: Date.now() + 60_000, remaining: 60, elapsed: 0, runStartedAt: null }, { focus: 25, short: 5, long: 15 })?.countdown);
console.log('ok - timer notification info still builds');

console.log('feature checks passed.');
