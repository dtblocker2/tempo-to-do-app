import assert from 'node:assert/strict';
import { parseTaskInput } from '../src/lib/nlp';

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

console.log(`\n${passed} voice checks passed.`);
