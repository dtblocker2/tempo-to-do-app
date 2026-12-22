import assert from 'node:assert/strict';
import { applyFeedOccurrences, expandIcs, icsTaskId } from '../src/lib/ics';
import { buildTaskTimePatch, taskTimeLabel } from '../src/lib/tasks';
import { buildDayItems } from '../src/lib/layers';
import { feedNameFromUrl, normalizeIcsUrl } from '../src/lib/calendarSync';
import type { CalendarFeed, Task } from '../src/types';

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

const from = new Date(2026, 5, 10, 0, 0, 0); // Wednesday 10 June 2026

const basicIcs = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Test//EN',
  'BEGIN:VEVENT',
  'UID:evt-1@test',
  'DTSTART:20260611T090000',
  'DTEND:20260611T103000',
  'SUMMARY:Team planning',
  'LOCATION:Room 4',
  'DESCRIPTION:Weekly sync\\, bring notes',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:evt-2@test',
  'DTSTART;VALUE=DATE:20260612',
  'SUMMARY:Public holiday',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('ics: reads a timed event and an all-day event', () => {
  const events = expandIcs(basicIcs, { from, days: 30 });
  assert.equal(events.length, 2);
  const first = events.find((e) => e.uid === 'evt-1@test');
  assert.ok(first);
  assert.equal(first.title, 'Team planning');
  assert.equal(first.dateKey, '2026-06-11');
  assert.equal(first.time, '09:00');
  assert.equal(first.endDateKey, '2026-06-11');
  assert.equal(first.endTime, '10:30');
  assert.equal(first.location, 'Room 4');
  assert.equal(first.description, 'Weekly sync, bring notes');
  const second = events.find((e) => e.uid === 'evt-2@test');
  assert.ok(second);
  assert.equal(second.dateKey, '2026-06-12');
  assert.equal(second.time, undefined);
  assert.equal(second.allDay, true);
});

test('ics: folded lines and escaped commas are read', () => {
  const folded = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:fold@test',
    'DTSTART:20260615T140000',
    'SUMMARY:Long event title that is',
    '  folded across lines',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const events = expandIcs(folded, { from, days: 30 });
  assert.equal(events[0].title, 'Long event title that is folded across lines');
});

test('ics: weekly repeat with BYDAY expands in the window', () => {
  const weekly = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:weekly@test',
    'DTSTART:20260601T180000',
    'RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE;COUNT=4',
    'SUMMARY:Gym',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\n');
  // 1 June 2026 is a Monday. Count 4: Mon 1, Wed 3, Mon 8, Wed 10.
  const events = expandIcs(weekly, { from, days: 30 });
  assert.deepEqual(events.map((e) => `${e.dateKey}T${e.time}`), ['2026-06-10T18:00']);
  const wider = expandIcs(weekly, { from: new Date(2026, 5, 1), days: 30 });
  assert.equal(wider.length, 4);
  assert.equal(wider[0].dateKey, '2026-06-01');
  assert.equal(wider[3].dateKey, '2026-06-10');
});

test('ics: daily repeat respects UNTIL and EXDATE', () => {
  const daily = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:daily@test',
    'DTSTART:20260610T080000',
    'RRULE:FREQ=DAILY;UNTIL=20260613T080000',
    'EXDATE:20260611T080000',
    'SUMMARY:Stretch',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\n');
  const events = expandIcs(daily, { from, days: 10 });
  assert.deepEqual(events.map((e) => e.dateKey), ['2026-06-10', '2026-06-12', '2026-06-13']);
});

test('ics: yearly and monthly repeats land on the right days', () => {
  const yearly = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:yearly@test',
    'DTSTART;VALUE=DATE:20200115',
    'RRULE:FREQ=YEARLY',
    'SUMMARY:Anniversary',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:monthly@test',
    'DTSTART:20260620T100000',
    'RRULE:FREQ=MONTHLY;COUNT=2',
    'SUMMARY:Rent',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\n');
  const events = expandIcs(yearly, { from, days: 400 });
  assert.ok(events.some((e) => e.uid === 'yearly@test' && e.dateKey === '2027-01-15'));
  const rent = events.filter((e) => e.uid === 'monthly@test');
  assert.deepEqual(rent.map((e) => e.dateKey), ['2026-06-20', '2026-07-20']);
});

const feed: CalendarFeed = { id: 'feed-1', name: 'Work', url: 'https://example.com/work.ics', listId: 'work', color: '#4f6ef7' };

test('feed sync: events become tasks on the chosen list and update in place', () => {
  const occurrences = expandIcs(basicIcs, { from, days: 30 });
  const first = applyFeedOccurrences([], feed, occurrences, new Date(2026, 5, 10, 8, 0, 0));
  assert.equal(first.added, 2);
  assert.equal(first.tasks.length, 2);
  const planned = first.tasks.find((t) => t.title === 'Team planning');
  assert.ok(planned);
  assert.equal(planned.listId, 'work');
  assert.equal(planned.dueDate, '2026-06-11');
  assert.equal(planned.dueTime, '09:00');
  assert.equal(planned.ics?.feedId, 'feed-1');
  assert.equal(planned.id, icsTaskId('feed-1', 'evt-1@test', 'once'));

  // Second sync with the same data adds nothing and does not duplicate.
  const second = applyFeedOccurrences(first.tasks, feed, occurrences, new Date(2026, 5, 10, 9, 0, 0));
  assert.equal(second.added, 0);
  assert.equal(second.updated, 0);
  assert.equal(second.tasks.length, 2);

  // Changed title and time update the same task.
  const changed = expandIcs(basicIcs.replace('Team planning', 'Team planning v2').replace('20260611T090000', '20260611T093000'), { from, days: 30 });
  const third = applyFeedOccurrences(second.tasks, { ...feed, listId: 'personal' }, changed, new Date(2026, 5, 10, 10, 0, 0));
  assert.equal(third.added, 0);
  // Both tasks moved to the new list, and the changed event also got its new title and time.
  assert.equal(third.updated, 2);
  const moved = third.tasks.find((t) => t.title === 'Team planning v2');
  assert.ok(moved);
  assert.equal(moved.dueTime, '09:30');
  assert.equal(moved.listId, 'personal');
  assert.equal(third.tasks.find((t) => t.title === 'Public holiday')?.listId, 'personal');
});

test('feed sync: stale uncompleted tasks are removed but completed ones stay', () => {
  const occurrences = expandIcs(basicIcs, { from, days: 30 });
  const first = applyFeedOccurrences([], feed, occurrences, new Date(2026, 5, 10, 8, 0, 0));
  const history = first.tasks.map((t) => (t.title === 'Public holiday' ? ({ ...t, completed: true, completedAt: '2026-06-12T10:00:00.000Z' } as Task) : t));
  const removed = applyFeedOccurrences(history, feed, [], new Date(2026, 5, 13, 8, 0, 0));
  assert.equal(removed.removed, 1);
  assert.equal(removed.tasks.length, 1);
  assert.equal(removed.tasks[0].completed, true);
});

test('task time: start and end build a due date and label', () => {
  const patch = buildTaskTimePatch({ startDate: '2026-06-11', startTime: '09:00', endDate: '2026-06-11', endTime: '10:30' });
  assert.equal(patch.dueDate, '2026-06-11');
  assert.equal(patch.dueTime, '10:30');
  assert.equal(patch.startTime, '09:00');
  assert.equal(patch.endTime, '10:30');
  assert.equal(taskTimeLabel({ startTime: '09:00', endTime: '10:30', dueTime: '10:30' }), '9:00 AM – 10:30 AM');
  assert.equal(taskTimeLabel({ dueTime: '10:30' }), '10:30 AM');

  const startOnly = buildTaskTimePatch({ startDate: '2026-06-12', startTime: '15:00' });
  assert.equal(startOnly.dueDate, '2026-06-12');
  assert.equal(startOnly.dueTime, '15:00');

  const cleared = buildTaskTimePatch({});
  assert.equal(cleared.dueDate, undefined);
  assert.equal(cleared.startDate, undefined);
  assert.deepEqual(cleared.reminders, []);
});

test('calendar links: webcal and bare hosts become https links with a friendly name', () => {
  assert.equal(normalizeIcsUrl('webcal://example.com/cal.ics'), 'https://example.com/cal.ics');
  assert.equal(normalizeIcsUrl('calendar.google.com/ical/abc/basic.ics'), 'https://calendar.google.com/ical/abc/basic.ics');
  assert.equal(feedNameFromUrl('https://example.com/team_holidays.ics'), 'team holidays');
});

test('layers: a timed task that runs past midnight shows on each day it touches', () => {
  const task: Task = {
    id: 't-late', title: 'Late study', notes: '', listId: 'inbox', completed: false,
    dueDate: '2026-06-10', dueTime: '22:00', durationMin: 180, priority: 'none', tags: [],
    subtasks: [], attachments: [], comments: [], assignees: [], reminders: [], repeat: 'none',
    constantReminder: false, createdAt: '2026-06-10T08:00:00.000Z', order: 1,
  };
  const data = {
    lists: [{ id: 'inbox', name: 'Inbox', color: '#4f6ef7', icon: 'inbox', background: '', members: [] }],
    tasks: [task], habits: [], countdowns: [], focusSessions: [],
    settings: { timeline: { tasks: true, focus: false, events: false, habits: false, countdowns: false }, hideCompletedInTimeline: false },
  } as unknown as Parameters<typeof buildDayItems>[0];

  const before = buildDayItems(data, '2026-06-09');
  assert.equal(before.length, 0);

  const firstDay = buildDayItems(data, '2026-06-10');
  assert.equal(firstDay.length, 1);
  assert.equal(firstDay[0].timed, true);
  assert.equal(firstDay[0].start, 22 * 60);
  assert.equal(firstDay[0].duration, 120);
  assert.equal(firstDay[0].fullStart, 22 * 60);
  assert.equal(firstDay[0].fullDuration, 180);
  assert.equal(firstDay[0].taskId, 't-late');

  const nextDay = buildDayItems(data, '2026-06-11');
  assert.equal(nextDay.length, 1);
  assert.equal(nextDay[0].start, 0);
  assert.equal(nextDay[0].duration, 60);
  assert.equal(nextDay[0].fullStart, 22 * 60);
  assert.equal(nextDay[0].fullDuration, 180);
  assert.equal(nextDay[0].taskId, 't-late');
  assert.notEqual(nextDay[0].id, firstDay[0].id);

  assert.equal(buildDayItems(data, '2026-06-12').length, 0);

  // A short task that ends before midnight stays on its own day only.
  const shortData = { ...data, tasks: [{ ...task, durationMin: 60 }] } as typeof data;
  assert.equal(buildDayItems(shortData, '2026-06-10').length, 1);
  assert.equal(buildDayItems(shortData, '2026-06-11').length, 0);
});

test('layers: a repeating task shows on each repeat day', () => {
  const task: Task = {
    id: 't-repeat', title: 'Read 20 pages', notes: '', listId: 'inbox', completed: false,
    dueDate: '2026-06-10', dueTime: undefined, durationMin: 30, priority: 'none', tags: [],
    subtasks: [], attachments: [], comments: [], assignees: [], reminders: [], repeat: 'daily',
    repeatEvery: 1, repeatIndex: 1, repeatDays: [], constantReminder: false, createdAt: '2026-06-10T08:00:00.000Z', order: 1,
  };
  const data = {
    lists: [{ id: 'inbox', name: 'Inbox', color: '#4f6ef7', icon: 'inbox', background: '', members: [] }],
    tasks: [task], habits: [], countdowns: [], focusSessions: [],
    settings: { timeline: { tasks: true, focus: false, events: false, habits: false, countdowns: false }, hideCompletedInTimeline: false },
  } as unknown as Parameters<typeof buildDayItems>[0];

  const firstDay = buildDayItems(data, '2026-06-10');
  assert.equal(firstDay.length, 1);
  assert.equal(firstDay[0].taskId, 't-repeat');
  assert.equal(firstDay[0].projected, false);
  assert.equal(firstDay[0].occurrenceDate, '2026-06-10');

  const nextDay = buildDayItems(data, '2026-06-11');
  assert.equal(nextDay.length, 1);
  assert.equal(nextDay[0].taskId, 't-repeat');
  assert.equal(nextDay[0].projected, true);
  assert.equal(nextDay[0].occurrenceDate, '2026-06-11');

  assert.equal(buildDayItems(data, '2026-06-09').length, 0);
});

console.log(`\n${passed} calendar checks passed.`);
