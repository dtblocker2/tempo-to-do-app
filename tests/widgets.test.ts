import assert from 'node:assert/strict';
import { advanceRepeat, countdownLabel, nextCountdownTarget } from '../src/lib/countdown';
import { buildWidgetSnapshot } from '../src/lib/widgetSnapshot';
import { MINECRAFT_DYES, TASK_WIDGET_BUILTIN_FILTERS, WIDGET_THEMES } from '../src/lib/widgets';
import { createSeedData, defaultSettings } from '../src/lib/seed';
import { dateKey } from '../src/lib/date';

const now = new Date(2026, 5, 10, 12, 0, 0); // 10 June 2026, 12:00 local time
const today = '2026-06-10';

function makeData() {
  const seed: any = createSeedData();
  return {
    ...seed,
    lists: [{ id: 'inbox', name: 'Inbox', color: '#4f6ef7', icon: 'Inbox', background: 'mist', members: ['u-alex'] }],
    tasks: [
      { id: 't-over', title: 'Overdue thing', notes: '', listId: 'inbox', completed: false, dueDate: '2026-06-09', dueTime: '10:00', priority: 'high', tags: [], subtasks: [], attachments: [], comments: [], assignees: [], reminders: [], repeat: 'none', constantReminder: false, createdAt: now.toISOString(), order: 1 },
      { id: 't-today', title: 'Today thing', notes: '', listId: 'inbox', completed: false, dueDate: today, dueTime: '14:00', durationMin: 30, priority: 'medium', tags: [], subtasks: [], attachments: [], comments: [], assignees: [], reminders: [], repeat: 'none', constantReminder: false, createdAt: now.toISOString(), order: 2 },
      { id: 't-done', title: 'Done thing', notes: '', listId: 'inbox', completed: true, dueDate: today, priority: 'none', tags: [], subtasks: [], attachments: [], comments: [], assignees: [], reminders: [], repeat: 'none', constantReminder: false, createdAt: now.toISOString(), order: 3 },
      { id: 't-future', title: 'Future thing', notes: '', listId: 'inbox', completed: false, dueDate: '2026-06-20', priority: 'none', tags: [], subtasks: [], attachments: [], comments: [], assignees: [], reminders: [], repeat: 'none', constantReminder: false, createdAt: now.toISOString(), order: 4 },
      { id: 't-wont', title: 'Wont thing', notes: '', listId: 'inbox', completed: false, wontDo: true, priority: 'none', tags: [], subtasks: [], attachments: [], comments: [], assignees: [], reminders: [], repeat: 'none', constantReminder: false, createdAt: now.toISOString(), order: 5 },
      { id: 't-nodate', title: 'Someday thing', notes: '', listId: 'inbox', completed: false, priority: 'none', tags: [], subtasks: [], attachments: [], comments: [], assignees: [], reminders: [], repeat: 'none', constantReminder: false, createdAt: now.toISOString(), order: 6 },
    ],
    habits: [
      { id: 'h-check', name: 'Stretch', icon: 'Activity', color: '#0e9f76', target: 7, schedule: [0, 1, 2, 3, 4, 5, 6], log: { [today]: true }, createdAt: now.toISOString(), kind: 'check' },
      { id: 'h-goal', name: 'Read books', icon: 'BookOpen', color: '#8b5cf6', target: 3, schedule: [0, 1, 2, 3, 4, 5, 6], log: {}, createdAt: now.toISOString(), kind: 'check', period: 'weekly' },
    ],
    countdowns: [
      { id: 'c-past', title: 'Past trip', date: '2026-06-05', color: '#ef7a6b', repeat: 'none' },
      { id: 'c-today', title: 'Today moment', date: today, color: '#4f6ef7', repeat: 'none' },
      { id: 'c-future', title: 'Future launch', date: '2026-06-20', time: '15:00', color: '#8b5cf6', repeat: 'none' },
      { id: 'c-repeat', title: 'New Year', date: '2025-01-01', color: '#0e9f76', repeat: 'yearly' },
      { id: 'c-timed-past', title: 'Morning call', date: today, time: '09:00', color: '#d98a12', repeat: 'none' },
    ],
    transactions: [
      { id: 'x1', type: 'income', amount: 100, category: 'Gift', date: today, note: '', createdAt: now.toISOString() },
      { id: 'x2', type: 'expense', amount: 30, category: 'Food', date: today, note: '', createdAt: now.toISOString() },
    ],
    wishlist: [{ id: 'w1', name: 'Lamp', target: 50, saved: 20, color: '#4f6ef7', createdAt: now.toISOString() }],
    settings: { ...defaultSettings, timeline: { tasks: true, focus: true, events: true, habits: true, countdowns: true } },
  };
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

// 1. Countdown logic: past -> days since, repeat -> next occurrence.
test('countdown: past one-off moment shows days since', () => {
  const label = countdownLabel({ date: '2026-06-05' }, now);
  assert.equal(label.big, '5');
  assert.equal(label.small, 'days since');
  assert.equal(label.past, true);
});

test('countdown: yesterday shows 1 day since', () => {
  const label = countdownLabel({ date: '2026-06-09' }, now);
  assert.equal(label.big, '1');
  assert.equal(label.small, 'day since');
});

test('countdown: future moment counts down', () => {
  const label = countdownLabel({ date: '2026-06-20', time: '15:00' }, now);
  assert.equal(label.big, '10');
  assert.equal(label.small, 'days to go');
  assert.equal(label.past, false);
});

test('countdown: date-only today shows Today is the day', () => {
  const label = countdownLabel({ date: today }, now);
  assert.equal(label.big, 'Today');
  assert.equal(label.small, 'is the day');
});

test('countdown: timed moment earlier today shows Today was the day', () => {
  const label = countdownLabel({ date: today, time: '09:00' }, now);
  assert.equal(label.big, 'Today');
  assert.equal(label.small, 'was the day');
  assert.equal(label.past, true);
});

test('countdown: timed moment later today shows hours and minutes to go', () => {
  const label = countdownLabel({ date: today, time: '14:30' }, now);
  assert.equal(label.big, '2h 30m');
  assert.equal(label.small, 'to go');
});

test('countdown: repeating yearly moment shows next occurrence', () => {
  const info = nextCountdownTarget({ date: '2025-01-01', repeat: 'yearly' }, now);
  assert.equal(info.dateKey, '2027-01-01');
  assert.equal(info.repeating, true);
  assert.equal(info.past, false);
  const label = countdownLabel({ date: '2025-01-01', repeat: 'yearly' }, now);
  assert.equal(label.small, 'days to go');
  assert.ok(Number(label.big) > 100);
});

test('countdown: repeating daily moment targets today before its time', () => {
  const info = nextCountdownTarget({ date: '2026-01-01', repeat: 'daily' }, now);
  assert.equal(info.dateKey, '2026-06-10');
  const afterToday = new Date(2026, 5, 11, 8, 0, 0);
  assert.equal(nextCountdownTarget({ date: '2026-01-01', repeat: 'daily' }, afterToday).dateKey, '2026-06-11');
});

test('countdown: repeat advance handles weekdays', () => {
  const friday = new Date(2026, 5, 12, 23, 59, 59);
  const next = advanceRepeat(friday, 'weekdays');
  assert.equal(dateKey(next), '2026-06-15');
});

// 2. Each widget's snapshot data.
test('widget today: shows today and overdue open tasks only', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  assert.equal(snap.taskCount, 2);
  assert.deepEqual(snap.tasks.map((t) => t.id), ['t-over', 't-today']);
  assert.equal(snap.tasks[0].time, 'Overdue · 10:00 AM');
  assert.equal(snap.tasks[1].time, '2:00 PM');
});

test('widget habits: shows today habits and done count', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  assert.equal(snap.habitTotal, 2);
  assert.equal(snap.habitDone, 1);
  assert.ok(snap.habits.some((h) => h.id === 'h-check' && h.done));
});

test('widget countdown: includes every countdown so a widget can follow any one', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  assert.equal(snap.countdowns.length, 5);
  assert.deepEqual(snap.countdowns.map((c) => c.id), ['c-past', 'c-today', 'c-future', 'c-repeat', 'c-timed-past']);
  assert.equal(snap.countdowns.find((c) => c.id === 'c-repeat')?.repeat, 'yearly');
  assert.equal(snap.countdowns.find((c) => c.id === 'c-future')?.time, '15:00');
  // Picking a specific countdown works for any id, not just the nearest one.
  const specific = snap.countdowns.find((c) => c.id === 'c-past');
  assert.ok(specific);
  assert.equal(countdownLabel(specific!, now).small, 'days since');
});

test('widget timeline: shows timed item for today', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  const item = snap.timeline.find((i) => i.title === 'Today thing');
  assert.ok(item, 'timed task appears on the timeline');
  assert.equal(item!.time, '2:00 PM');
});

test('widget timeline: keeps targeted items, timed first then all-day', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  const times = snap.timeline.map((i) => i.time);
  const firstAllDay = times.indexOf('All day');
  assert.ok(firstAllDay > 0, 'has timed and all-day items');
  assert.ok(times.slice(0, firstAllDay).every((t) => t !== 'All day'), 'timed items come first');
  assert.ok(times.slice(firstAllDay).every((t) => t === 'All day'), 'all-day items come after timed items');
  assert.ok(snap.timeline.some((i) => i.title === 'Today moment'), 'today countdown appears');
  assert.ok(snap.timeline.some((i) => i.title === 'Done thing' && i.done), 'done state is kept');
});

test('widget timeline: does not cut off items after eight', () => {
  const data = makeData();
  for (let i = 0; i < 15; i += 1) {
    data.tasks.push({
      ...data.tasks[1],
      id: `t-extra-${i}`,
      title: `Extra ${i}`,
      dueTime: `${String(6 + i).padStart(2, '0')}:00`,
    });
  }
  const snap = buildWidgetSnapshot(data, now);
  assert.ok(snap.timeline.length > 15, 'all timeline items are sent to the widget');
  assert.ok(snap.timeline.some((i) => i.title === 'Extra 14'));
});

test('widget timeline: includes tomorrow so the widget can roll over at midnight', () => {
  const data = makeData();
  data.tasks.push({ ...data.tasks[3], id: 't-tomorrow', title: 'Tomorrow thing', dueDate: '2026-06-11', dueTime: '09:30' });
  data.countdowns.push({ id: 'c-tomorrow', title: 'Tomorrow moment', date: '2026-06-11', color: '#0e9f76', repeat: 'none' });
  const snap = buildWidgetSnapshot(data, now);
  assert.equal(snap.timelineNextDate, '2026-06-11');
  assert.ok(snap.timeline.every((i) => i.title !== 'Tomorrow thing'), 'tomorrow items are not in the today list');
  assert.ok(snap.timelineNext.some((i) => i.title === 'Tomorrow thing' && i.time === '9:30 AM'));
  assert.ok(snap.timelineNext.some((i) => i.title === 'Tomorrow moment' && i.time === 'All day'));
  // At midnight the re-rendered widget reads the next-day list from the same snapshot.
  const nextSnap = buildWidgetSnapshot(data, new Date(2026, 5, 11, 0, 5, 0));
  assert.equal(nextSnap.date, '2026-06-11');
  assert.ok(nextSnap.timeline.some((i) => i.title === 'Tomorrow thing'));
});

test('widget money: balance and free balance', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  assert.equal(snap.money?.balance, 70);
  assert.equal(snap.money?.freeBalance, 50);
});

test('widget goals: weekly goal appears with target', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  const goal = snap.goals?.find((g) => g.id === 'h-goal');
  assert.ok(goal);
  assert.equal(goal!.target, 3);
  assert.equal(goal!.name, 'Read books');
});

test('widget task list: pending tasks include undated, exclude completed and wont do', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  const titles = (snap.allTasks ?? []).map((t) => t.title);
  assert.ok(titles.includes('Someday thing'));
  assert.ok(titles.includes('Future thing'));
  assert.ok(!titles.includes('Done thing'));
  assert.ok(!titles.includes('Wont thing'));
});

test('widget task list: tasks carry list, due date and priority for per-widget filters', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  const task = (snap.allTasks ?? []).find((t) => t.id === 't-today');
  assert.equal(task?.listId, 'inbox');
  assert.equal(task?.dueDate, today);
  assert.equal(task?.priority, 'medium');
  assert.deepEqual(snap.taskLists?.map((l) => l.id), ['inbox']);
  assert.ok((snap.completedTasks ?? []).some((t) => t.id === 't-done' && t.done));
});

test('widget task list: smart filters include their matching task ids', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  const high = snap.taskFilters?.find((f) => f.id === 'f-high');
  assert.ok(high?.taskIds.includes('t-over'));
  assert.ok(!high?.taskIds.includes('t-today'));
  const week = snap.taskFilters?.find((f) => f.id === 'f-week');
  assert.ok(week?.taskIds.includes('t-today'));
  assert.ok(!week?.taskIds.includes('t-future'));
});

test('widget task list: built-in filter ids are unique and complete', () => {
  assert.deepEqual(
    TASK_WIDGET_BUILTIN_FILTERS.map((filter) => filter.id),
    ['all', 'today', 'overdue', 'next7', 'high', 'nodate', 'completed'],
  );
});

test('widget heatmap: seven days ending today', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  assert.equal(snap.heatDays?.length, 7);
  assert.equal(snap.heatDays?.[6].date, today);
  assert.equal(snap.heatDays?.[6].count, 1);
});

// 3. Themes and Minecraft dyes.
test('widget themes: three themes and twelve dyes', () => {
  assert.equal(WIDGET_THEMES.length, 3);
  assert.deepEqual(WIDGET_THEMES.map((t) => t.label), ['Minimalist', 'Brutalist', 'Simple']);
  assert.equal(MINECRAFT_DYES.length, 12);
  assert.equal(new Set(MINECRAFT_DYES.map((d) => d.id)).size, 12);
  for (const dye of MINECRAFT_DYES) assert.match(dye.accent, /^#[0-9A-Fa-f]{6}$/);
});

test('widget snapshot: theme and dye come from settings', () => {
  const data = makeData();
  const before = buildWidgetSnapshot(data, now);
  assert.equal(before.widgetTheme, 'simple');
  assert.equal(before.widgetDye, 'blue');
  data.settings.widgetTheme = 'brutalist';
  data.settings.widgetDye = 'red';
  const after = buildWidgetSnapshot(data, now);
  assert.equal(after.widgetTheme, 'brutalist');
  assert.equal(after.widgetDye, 'red');
});

test('default settings include widget theme and dye', () => {
  assert.equal(defaultSettings.widgetTheme, 'simple');
  assert.equal(defaultSettings.widgetDye, 'blue');
});

test('widget rollover: next day data is saved for midnight', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  assert.equal(snap.nextDay?.date, '2026-06-11');
  assert.deepEqual(snap.nextDay?.tasks.map((t) => t.id), ['t-over', 't-today']);
  assert.equal(snap.nextDay?.tasks.find((t) => t.id === 't-today')?.time, 'Overdue · 2:00 PM');
  assert.equal(snap.nextDay?.taskCount, 2);
  assert.equal(snap.nextDay?.heatDays.length, 7);
  assert.equal(snap.nextDay?.heatDays[6].date, '2026-06-11');
  assert.equal(snap.nextDay?.heatMonth.length, 30);
  assert.equal(snap.nextDay?.heatMonth[29].date, '2026-06-11');
  assert.equal(snap.nextDay?.habitTotal, 2);
  assert.equal(snap.nextDay?.habitDone, 0);
  assert.equal(snap.nextDay?.goals?.length, 1);
});

test('widget heatmap: thirty day data ends today', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  assert.equal(snap.heatMonth?.length, 30);
  assert.equal(snap.heatMonth?.[29].date, today);
  assert.equal(snap.heatMonth?.[29].count, 1);
});

test('widget task list: tasks carry raw due time and smart filters store both states', () => {
  const data = makeData();
  data.filters = [{ id: 'f-any-high', name: 'Any high', priority: 'high', tags: [], listIds: [], due: 'any', status: 'all' }];
  const snap = buildWidgetSnapshot(data, now);
  assert.equal(snap.allTasks?.find((t) => t.id === 't-today')?.dueTime, '14:00');
  const f = snap.taskFilters?.[0];
  assert.deepEqual(f?.pendingIds, ['t-over']);
  assert.deepEqual(f?.completedIds, ['t-over']);
  assert.deepEqual(f?.taskIds, ['t-over']);
  assert.deepEqual(f?.nextPendingIds, ['t-over']);
  assert.deepEqual(f?.nextTaskIds, ['t-over']);
});

test('widget task list: active-only smart filters do not match completed tasks', () => {
  const snap = buildWidgetSnapshot(makeData(), now);
  const high = snap.taskFilters?.find((f) => f.id === 'f-high');
  assert.deepEqual(high?.pendingIds, ['t-over']);
  assert.deepEqual(high?.completedIds, []);
  assert.deepEqual(high?.taskIds, ['t-over']);
});

test('widget rollover: tomorrow smart filter ids drop tasks that leave the week', () => {
  const data = makeData();
  data.filters = [{ id: 'f-week', name: 'This week', priority: 'any', tags: [], listIds: [], due: 'week', status: 'active' }];
  const snap = buildWidgetSnapshot(data, now);
  const f = snap.taskFilters?.[0];
  assert.deepEqual(f?.taskIds, ['t-today']);
  assert.deepEqual(f?.nextPendingIds, []);
  assert.deepEqual(f?.nextTaskIds, []);
});

console.log(`\n${passed} widget checks passed.`);
