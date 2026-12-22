import assert from 'node:assert/strict';
import { parseMoveCommand, parseTaskInput, parseTaskInputs } from '../src/lib/nlp';

const now = new Date(2026, 5, 10, 9, 0, 0); // Wednesday 10 June 2026, 09:00 local time
const lists = [
  { id: 'inbox', name: 'Inbox' },
  { id: 'work', name: 'Work' },
  { id: 'personal', name: 'Personal' },
  { id: 'learning', name: 'Learning' },
] as any;

const say = (text: string) => parseTaskInput(text, lists, now, { commands: true });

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

test('voice: "add task to list Work buy milk" picks the list and title', () => {
  const parsed = say('add task to list Work buy milk');
  assert.equal(parsed.listId, 'work');
  assert.equal(parsed.title, 'buy milk');
});

test('voice: "add task to the Work list buy milk" picks the list', () => {
  const parsed = say('Add task to the Work list buy milk');
  assert.equal(parsed.listId, 'work');
  assert.equal(parsed.title, 'buy milk');
});

test('voice: list name after the title and a due time', () => {
  const parsed = say('add buy milk to Work list tomorrow 6pm');
  assert.equal(parsed.listId, 'work');
  assert.equal(parsed.title, 'buy milk');
  assert.equal(parsed.dueDate, '2026-06-11');
  assert.equal(parsed.dueTime, '18:00');
});

test('voice: "remind me to ..." sets title, list, day and time', () => {
  const parsed = say('Remind me to call mom to Personal list Friday at 5pm');
  assert.equal(parsed.title, 'call mom');
  assert.equal(parsed.listId, 'personal');
  assert.equal(parsed.dueDate, '2026-06-12');
  assert.equal(parsed.dueTime, '17:00');
});

test('voice: spoken priority, tag, duration and repeat', () => {
  const parsed = say('add buy milk Work list low priority tagged errands for half an hour every day');
  assert.equal(parsed.title, 'buy milk');
  assert.equal(parsed.listId, 'work');
  assert.equal(parsed.priority, 'low');
  assert.deepEqual(parsed.tags, ['errands']);
  assert.equal(parsed.durationMin, 30);
  assert.equal(parsed.repeat, 'daily');
});

test('repeat words in a task name stay in the title', () => {
  const weekly = say('add weekly team sync to Work list');
  assert.equal(weekly.title, 'weekly team sync');
  assert.equal(weekly.repeat, 'none');

  const daily = say('daily standup notes');
  assert.equal(daily.title, 'daily standup notes');
  assert.equal(daily.repeat, 'none');

  const twice = say('add gym twice weekly');
  assert.equal(twice.title, 'gym twice weekly');
  assert.equal(twice.repeat, 'none');
});

test('clear repeat requests still set a repeat', () => {
  const every = say('add water plants every week');
  assert.equal(every.title, 'water plants');
  assert.equal(every.repeat, 'weekly');

  const repeatWord = say('add pay rent repeat monthly');
  assert.equal(repeatWord.title, 'pay rent');
  assert.equal(repeatWord.repeat, 'monthly');
});

test('voice: "to list" with a colon and leading list name', () => {
  const colon = say('add task to list Work: finish the report tomorrow');
  assert.equal(colon.listId, 'work');
  assert.equal(colon.title, 'finish the report');
  assert.equal(colon.dueDate, '2026-06-11');

  const leading = say('Work: send invoice tomorrow');
  assert.equal(leading.listId, 'work');
  assert.equal(leading.title, 'send invoice');
  assert.equal(leading.dueDate, '2026-06-11');
});

test('voice: named list phrase inside a title when another list is used first', () => {
  const parsed = say('add task to Learning list revise algebra');
  assert.equal(parsed.listId, 'learning');
  assert.equal(parsed.title, 'revise algebra');
});

test('voice: unknown list words stay in the title', () => {
  const parsed = say('add call the plumber tomorrow');
  assert.equal(parsed.listId, undefined);
  assert.equal(parsed.title, 'call the plumber');
  assert.equal(parsed.dueDate, '2026-06-11');
});

test('typed titles keep command words when commands are off', () => {
  const plain = parseTaskInput('Add a new landing page', lists, now);
  assert.equal(plain.title, 'Add a new landing page');
  const card = parseTaskInput('Add dark mode to settings', lists, now);
  assert.equal(card.title, 'Add dark mode to settings');
  assert.equal(card.listId, undefined);
});

test('quick add still reads the old symbol style', () => {
  const parsed = parseTaskInput('Send deck tomorrow 3pm !high #work @Work for 45m', lists, now, { commands: true });
  assert.equal(parsed.title, 'Send deck');
  assert.equal(parsed.listId, 'work');
  assert.equal(parsed.dueDate, '2026-06-11');
  assert.equal(parsed.dueTime, '15:00');
  assert.equal(parsed.priority, 'high');
  assert.deepEqual(parsed.tags, ['work']);
  assert.equal(parsed.durationMin, 45);
});

test('time range sets start time and duration', () => {
  const parsed = say('make task x from 1:00 pm to 7:00 pm');
  assert.equal(parsed.title, 'x');
  assert.equal(parsed.dueDate, '2026-06-10');
  assert.equal(parsed.dueTime, '13:00');
  assert.equal(parsed.durationMin, 360);
});

test('time range reads a date in the same sentence', () => {
  const parsed = say('make task revise notes tomorrow from 1pm to 7pm');
  assert.equal(parsed.title, 'revise notes');
  assert.equal(parsed.dueDate, '2026-06-11');
  assert.equal(parsed.dueTime, '13:00');
  assert.equal(parsed.durationMin, 360);
});

test('time range with the meridian only at the end', () => {
  const parsed = say('make task x from 1 to 7 pm');
  assert.equal(parsed.title, 'x');
  assert.equal(parsed.dueTime, '13:00');
  assert.equal(parsed.durationMin, 360);
});

test('time range that already ended moves to tomorrow', () => {
  const late = new Date(2026, 5, 10, 20, 0, 0);
  const parsed = parseTaskInput('make task x from 1:00 pm to 7:00 pm', lists, late, { commands: true });
  assert.equal(parsed.dueDate, '2026-06-11');
  assert.equal(parsed.dueTime, '13:00');
  assert.equal(parsed.durationMin, 360);
});

test('start time with a duration', () => {
  const parsed = say('make task x at 1:00 pm for 6 hours');
  assert.equal(parsed.title, 'x');
  assert.equal(parsed.dueDate, '2026-06-10');
  assert.equal(parsed.dueTime, '13:00');
  assert.equal(parsed.durationMin, 360);
});

test('every weekday with a time range', () => {
  const parsed = say('study every weekday from 9 to 10');
  assert.equal(parsed.title, 'study');
  assert.equal(parsed.repeat, 'weekdays');
  assert.equal(parsed.dueDate, '2026-06-10');
  assert.equal(parsed.dueTime, '09:00');
  assert.equal(parsed.durationMin, 60);
});

test('duration after lunch uses a usual time and moves to tomorrow when late', () => {
  const parsed = say('read for 2 hours after lunch');
  assert.equal(parsed.title, 'read');
  assert.equal(parsed.dueDate, '2026-06-10');
  assert.equal(parsed.dueTime, '13:00');
  assert.equal(parsed.durationMin, 120);

  const afternoon = new Date(2026, 5, 10, 16, 0, 0);
  const late = parseTaskInput('read for 2 hours after lunch', lists, afternoon, { commands: true });
  assert.equal(late.dueDate, '2026-06-11');
  assert.equal(late.dueTime, '13:00');
  assert.equal(late.durationMin, 120);
});

test('move command finds the task name and the new time', () => {
  const move = parseMoveCommand('move gym to 6pm', lists, now);
  assert.ok(move);
  assert.equal(move.query, 'gym');
  assert.equal(move.dueDate, '2026-06-10');
  assert.equal(move.dueTime, '18:00');

  const tomorrow = parseMoveCommand('move the gym task to tomorrow 9am', lists, now);
  assert.ok(tomorrow);
  assert.equal(tomorrow.query, 'gym');
  assert.equal(tomorrow.dueDate, '2026-06-11');
  assert.equal(tomorrow.dueTime, '09:00');

  assert.equal(parseMoveCommand('buy milk at 6pm', lists, now), null);
});

test('one sentence can hold more than one task', () => {
  const two = parseTaskInputs('buy milk; call mom at 5pm', lists, now, { commands: true });
  assert.equal(two.length, 2);
  assert.equal(two[0].title, 'buy milk');
  assert.equal(two[1].title, 'call mom');
  assert.equal(two[1].dueTime, '17:00');

  const withAnd = parseTaskInputs('buy milk and call mom at 5pm', lists, now, { commands: true });
  assert.equal(withAnd.length, 2);
  assert.equal(withAnd[0].title, 'buy milk');
  assert.equal(withAnd[1].title, 'call mom');

  const then = parseTaskInputs('buy milk then call mom', lists, now, { commands: true });
  assert.equal(then.length, 2);

  // "and" with no second time or cue keeps one task.
  const one = parseTaskInputs('buy bread and milk', lists, now, { commands: true });
  assert.equal(one.length, 1);
  assert.equal(one[0].title, 'buy bread and milk');
});

console.log(`\n${passed} voice checks passed.`);
