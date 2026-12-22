import { addDays } from 'date-fns';
import type {
  AppData,
  ClassInfo,
  ClassMark,
  ClassRecord,
  Collaborator,
  CountdownEvent,
  CustomFilter,
  DiaryEntry,
  FocusSession,
  Habit,
  HabitLog,
  KanbanBoard,
  LoanItem,
  Profile,
  Settings,
  Subtask,
  Task,
  TaskList,
  Transaction,
  WishItem,
} from '../types';
import { dateKey, parseKey } from './date';

export const APP_VERSION = 7;

const now = new Date();
const day = (n: number) => dateKey(addDays(now, n));
const stamp = (n: number, h = 9, m = 0) => {
  const d = addDays(now, n);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

let sid = 0;
const st = (title: string, done = false): Subtask => ({ id: `seed-st-${++sid}`, title, done });
let cid = 0;
const cm = (authorId: string, text: string, hoursAgo: number) => ({
  id: `seed-cm-${++cid}`,
  authorId,
  text,
  createdAt: new Date(Date.now() - hoursAgo * 3600_000).toISOString(),
});

export const collaborators: Collaborator[] = [
  { id: 'u-alex', name: 'dtblocker', email: 'dtblocker@tempo.app', color: '#4f6ef7', initials: 'DB' },
  { id: 'u-jamie', name: 'Jamie Lee', email: 'jamie@tempo.app', color: '#ef7a6b', initials: 'JL' },
  { id: 'u-priya', name: 'Priya Shah', email: 'priya@tempo.app', color: '#0e9f76', initials: 'PS' },
  { id: 'u-sam', name: 'Sam Rivera', email: 'sam@tempo.app', color: '#d98a12', initials: 'SR' },
];

/** Default chore list. Chores are optional tasks and stay separate from statistics. */
export const CHORES_LIST: TaskList = {
  id: 'chores',
  name: 'Chores',
  color: '#0ea5b7',
  icon: 'ShoppingBag',
  background: 'mint',
  members: ['u-alex'],
  description: 'Optional home duties. Kept out of statistics.',
  chore: true,
};

export const lists: TaskList[] = [
  { id: 'inbox', name: 'Inbox', color: '#64748b', icon: 'Inbox', background: 'mist', members: ['u-alex', 'u-jamie'], description: 'A place for things that arrive before they find a home.' },
  { id: 'work', name: 'Work', color: '#4f6ef7', icon: 'Briefcase', background: 'ocean', members: ['u-alex', 'u-jamie', 'u-priya', 'u-sam'], description: 'Projects, people, and the work that moves them forward.' },
  { id: 'personal', name: 'Personal', color: '#ef7a6b', icon: 'Home', background: 'peach', members: ['u-alex', 'u-priya'], description: 'A quieter list for everyday life.' },
  { id: 'learning', name: 'Learning', color: '#8b5cf6', icon: 'BookOpen', background: 'lavender', members: ['u-alex', 'u-sam'], description: 'Courses, books, and ideas worth sitting with.' },
  { id: 'studio', name: 'Studio', color: '#0e9f76', icon: 'Rocket', background: 'mint', members: ['u-alex', 'u-priya', 'u-jamie'], description: 'The side project that keeps getting more interesting.' },
  CHORES_LIST,
];

type SeedTask = Partial<Task> & { id: string; title: string; listId: string; order: number };

const base = (t: SeedTask, index: number): Task => ({
  notes: '',
  completed: false,
  priority: 'none',
  tags: [],
  subtasks: [],
  attachments: [],
  comments: [],
  assignees: [],
  reminders: [],
  repeat: 'none',
  constantReminder: false,
  createdAt: stamp(-8 + (index % 5), 9, index),
  ...t,
});

const launchSketch = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="320" viewBox="0 0 560 320"><rect width="560" height="320" fill="#f3efe6"/><rect x="28" y="28" width="504" height="264" rx="18" fill="#fffdf8" stroke="#e4dccb"/><circle cx="62" cy="62" r="10" fill="#4f6ef7"/><rect x="82" y="55" width="118" height="14" rx="7" fill="#1f2437"/><rect x="52" y="100" width="190" height="118" rx="12" fill="#dbe3ff"/><path d="M72 188l36-38 28 22 34-48 40 64z" fill="#4f6ef7"/><rect x="266" y="102" width="228" height="12" rx="6" fill="#1f2437"/><rect x="266" y="128" width="196" height="9" rx="4.5" fill="#a7adbd"/><rect x="266" y="147" width="214" height="9" rx="4.5" fill="#c3c7d2"/><rect x="266" y="166" width="168" height="9" rx="4.5" fill="#c3c7d2"/><rect x="266" y="198" width="92" height="28" rx="14" fill="#1f2437"/><rect x="52" y="242" width="438" height="9" rx="4.5" fill="#d6d0c2"/><rect x="52" y="262" width="310" height="9" rx="4.5" fill="#ddd8cc"/></svg>`,
)}`;

const seedTasks: SeedTask[] = [
  {
    id: 't-launch-brief', title: 'Finish Q4 launch brief', listId: 'work', order: 1, dueDate: day(0), dueTime: '10:00', startDate: day(-2), endDate: day(0), durationMin: 90, priority: 'high', tags: ['deep-work', 'launch'], assignees: ['u-alex', 'u-jamie'], reminders: [30], boardId: 'board-launch', columnId: 'col-progress',
    notes: '## Goal\nMake the launch story **simple enough to repeat**.\n\n- Lead with the customer problem\n- Show the three moments that matter\n- End with a clear ask\n\n> Clarity is kindness to the reader.',
    subtasks: [st('Pull the latest usage numbers', true), st('Tighten the narrative to one page', true), st('Add quotes from beta customers'), st('Ask Jamie for a final read')],
    attachments: [{ id: 'att-1', name: 'launch-brief-sketch.svg', type: 'image/svg+xml', dataUrl: launchSketch }],
    comments: [cm('u-jamie', 'The new opening is much stronger. I left one question on slide 4.', 3), cm('u-priya', 'Beta quote is ready — adding it to the shared doc now.', 1)],
  },
  {
    id: 't-design-review', title: 'Design review with the product team', listId: 'work', order: 2, dueDate: day(0), dueTime: '14:00', durationMin: 60, priority: 'medium', tags: ['meeting'], assignees: ['u-alex', 'u-priya'], reminders: [10], boardId: 'board-launch', columnId: 'col-review',
    notes: 'Bring the mobile onboarding flow and the empty states.\n\nQuestions to settle:\n1. Is the first win within two minutes?\n2. Which screens can we remove?',
    subtasks: [st('Share agenda in #design'), st('Review onboarding prototype')],
  },
  {
    id: 't-maya', title: 'Reply to Maya about the rebrand', listId: 'work', order: 3, dueDate: day(0), dueTime: '12:30', priority: 'medium', tags: ['email'], boardId: 'board-launch', columnId: 'col-backlog',
    notes: 'Answer the three questions on tone of voice. Mention the timeline for the logo refresh.',
    subtasks: [st('Answer the timeline question', true), st('Confirm the next workshop date')],
  },
  {
    id: 't-groceries-today', title: 'Pick up oat milk and coffee beans', listId: 'personal', order: 4, dueDate: day(0), dueTime: '18:00', priority: 'low', tags: ['errands'], repeat: 'weekly', reminders: [0],
    notes: 'Friday Market on 5th. Get the medium roast if the light roast is out.',
  },
  {
    id: 't-read-pages', title: "Read 20 pages of 'The Creative Act'", listId: 'learning', order: 5, dueDate: day(0), dueTime: '21:00', priority: 'low', tags: ['reading'], repeat: 'weekdays', durationMin: 30,
  },
  {
    id: 't-flights', title: 'Book flights for the Lisbon trip', listId: 'personal', order: 6, dueDate: day(0), dueTime: '16:00', priority: 'high', tags: ['travel'], reminders: [60], assignees: ['u-alex'],
    notes: 'Outbound on the 12th after 6 PM. Return on the 21st, ideally a direct flight.\n\nBudget: **€420** per person.',
    subtasks: [st('Compare dates on Google Flights'), st('Check baggage rules'), st('Confirm with Priya before booking')],
  },
  {
    id: 't-morning-pages', title: 'Morning pages and a slow coffee', listId: 'personal', order: 7, dueDate: day(0), dueTime: '08:15', completed: true, completedAt: stamp(0, 8, 20), priority: 'medium', tags: ['mindfulness'],
  },
  {
    id: 't-invoice', title: 'Send invoice for November retainer', listId: 'work', order: 8, dueDate: day(-1), dueTime: '17:00', priority: 'high', tags: ['finance'], reminders: [0],
    notes: 'Include the two extra workshop days. Payment terms: net 14.',
  },
  {
    id: 't-library', title: 'Renew library books', listId: 'personal', order: 9, dueDate: day(-2), priority: 'low', tags: ['errands'],
  },
  {
    id: 't-standup', title: 'Prepare slides for Monday standup', listId: 'work', order: 10, dueDate: day(1), dueTime: '09:30', durationMin: 45, priority: 'medium', tags: ['deep-work'], boardId: 'board-launch', columnId: 'col-backlog',
    notes: 'Three slides: shipped, learning, blocked.',
    subtasks: [st('Add the activation chart'), st('Write the one-line summary'), st('Keep it under five minutes')],
  },
  {
    id: 't-offsite', title: 'Team offsite planning', listId: 'work', order: 11, dueDate: day(3), dueTime: '11:00', startDate: day(1), endDate: day(5), durationMin: 180, priority: 'high', tags: ['planning', 'meeting'], assignees: ['u-alex', 'u-priya', 'u-sam'], reminders: [60], boardId: 'board-launch', columnId: 'col-backlog',
    notes: '## Themes\n- What we learned this quarter\n- What we will stop doing\n- One bet for next quarter\n\nVenue shortlist: Pinewood Lodge, The Foundry, Harbor Hall.',
    subtasks: [st('Shortlist three venues'), st('Draft the two-day agenda'), st('Book a facilitator'), st('Send dietary form')],
    comments: [cm('u-sam', 'Harbor Hall has a cancellation window until Tuesday. Worth keeping as backup.', 5)],
  },
  {
    id: 't-case-study', title: 'Draft portfolio case study', listId: 'studio', order: 12, dueDate: day(2), startDate: day(1), endDate: day(4), durationMin: 120, priority: 'medium', tags: ['writing', 'design'], boardId: 'board-studio', columnId: 'col-making',
    notes: 'Start with the outcome, then show the messy middle.',
    subtasks: [st('Choose the best screenshots'), st('Write the project summary'), st('Add a reflection section')],
  },
  {
    id: 't-typescript', title: 'Complete TypeScript generics module', listId: 'learning', order: 13, dueDate: day(4), priority: 'medium', tags: ['course'], durationMin: 60,
    subtasks: [st('Watch lesson 4.2', true), st('Finish the mapping exercise'), st('Write a short summary')],
  },
  {
    id: 't-hike', title: 'Plan weekend hike at Bear Ridge', listId: 'personal', order: 14, dueDate: day(5), priority: 'medium', tags: ['outdoor'],
    notes: 'Check the weather on Thursday. Trail is 7.4 miles with 1,200 ft elevation.',
    subtasks: [st('Check trail conditions'), st('Plan the snack list'), st('Charge the camera')],
  },
  {
    id: 't-subscriptions', title: 'Review subscription spending', listId: 'personal', order: 15, dueDate: day(6), priority: 'low', tags: ['finance'],
  },
  {
    id: 't-email-seq', title: 'Ship onboarding email sequence', listId: 'work', order: 16, dueDate: day(7), dueTime: '15:00', startDate: day(4), endDate: day(8), durationMin: 120, priority: 'high', tags: ['launch', 'email'], assignees: ['u-alex', 'u-jamie'], reminders: [60], boardId: 'board-launch', columnId: 'col-progress',
    notes: 'Five emails, one clear action each. Keep every note under 120 words.',
    subtasks: [st('Write welcome email'), st('Draft the first-win guide'), st('Add customer story', true), st('Proofread and schedule')],
  },
  {
    id: 't-voiceover', title: 'Record voiceover for demo video', listId: 'studio', order: 17, dueDate: day(8), priority: 'medium', tags: ['video'], boardId: 'board-studio', columnId: 'col-making',
  },
  {
    id: 't-daniel', title: 'Coffee with Daniel', listId: 'personal', order: 18, dueDate: day(2), dueTime: '10:00', priority: 'medium', tags: ['friends'], durationMin: 45,
  },
  {
    id: 't-gift', title: 'Buy a birthday gift for Mom', listId: 'personal', order: 19, dueDate: day(10), priority: 'medium', tags: ['gifts'],
    notes: 'She mentioned the ceramics class at the community studio.',
  },
  {
    id: 't-systems', title: "Read 'Thinking in Systems' — chapters 3–4", listId: 'learning', order: 20, dueDate: day(9), priority: 'low', tags: ['reading'],
  },
  {
    id: 't-reading-list', title: 'Organize reading list for next year', listId: 'learning', order: 21, priority: 'low', tags: ['reading'], boardId: 'board-studio', columnId: 'col-ideas',
  },
  {
    id: 't-ceramics', title: 'Explore ceramic workshop ideas', listId: 'personal', order: 22, priority: 'low', tags: ['hobbies'], boardId: 'board-studio', columnId: 'col-ideas',
  },
  {
    id: 't-website', title: 'Refresh personal website', listId: 'studio', order: 23, priority: 'medium', tags: ['design'],
    notes: 'Fewer projects, more context. Each case study needs a clear outcome.',
    subtasks: [st('Pick a type pairing'), st('Rewrite the home page'), st('Update project thumbnails')],
  },
  // Completed over the past week (feeds the statistics view)
  { id: 't-done-1', title: 'Update client onboarding checklist', listId: 'work', order: 24, completed: true, completedAt: stamp(-1, 16, 40), dueDate: day(-1), priority: 'high', tags: ['ops'], boardId: 'board-launch', columnId: 'col-done' },
  { id: 't-done-2', title: 'Finalize weekly grocery order', listId: 'personal', order: 25, completed: true, completedAt: stamp(-1, 11, 10), dueDate: day(-1), priority: 'low', tags: ['errands'] },
  { id: 't-done-3', title: 'Publish newsletter #24', listId: 'studio', order: 26, completed: true, completedAt: stamp(-2, 15, 5), dueDate: day(-2), priority: 'high', tags: ['writing'], boardId: 'board-studio', columnId: 'col-shipped' },
  { id: 't-done-4', title: 'Complete SQL joins practice', listId: 'learning', order: 27, completed: true, completedAt: stamp(-2, 20, 15), dueDate: day(-2), priority: 'medium', tags: ['course'] },
  { id: 't-done-5', title: 'Sync with design on icon set', listId: 'work', order: 28, completed: true, completedAt: stamp(-3, 13, 30), dueDate: day(-3), priority: 'medium', tags: ['meeting'], boardId: 'board-launch', columnId: 'col-done' },
  { id: 't-done-6', title: 'Call dentist for a check-up', listId: 'personal', order: 29, completed: true, completedAt: stamp(-4, 9, 25), dueDate: day(-4), priority: 'low', tags: ['health'] },
  { id: 't-done-7', title: 'Watch Figma variables workshop', listId: 'learning', order: 30, completed: true, completedAt: stamp(-5, 19, 0), dueDate: day(-5), priority: 'medium', tags: ['course'] },
  { id: 't-done-8', title: 'Send weekly project status', listId: 'work', order: 31, completed: true, completedAt: stamp(-5, 17, 20), dueDate: day(-5), priority: 'medium', tags: ['email'], boardId: 'board-launch', columnId: 'col-done' },
  { id: 't-done-9', title: 'Clean out downloads folder', listId: 'personal', order: 32, completed: true, completedAt: stamp(-6, 18, 45), dueDate: day(-6), priority: 'low', tags: ['errands'] },
  { id: 't-done-10', title: 'Submit conference talk proposal', listId: 'work', order: 33, completed: true, completedAt: stamp(-6, 12, 0), dueDate: day(-6), priority: 'high', tags: ['writing'] },
  { id: 't-done-11', title: 'Plan next month’s content calendar', listId: 'studio', order: 34, completed: true, completedAt: stamp(-8, 14, 15), dueDate: day(-8), priority: 'medium', tags: ['planning'] },
  { id: 't-done-12', title: 'Book annual health screening', listId: 'personal', order: 35, completed: true, completedAt: stamp(-9, 10, 0), dueDate: day(-9), priority: 'low', tags: ['health'] },
];

const tasks: Task[] = seedTasks.map((t, i) => base(t, i));

const makeLog = (idx: number): Record<string, boolean> => {
  const log: Record<string, boolean> = {};
  for (let i = 1; i <= 45; i++) {
    const pattern = (i * 5 + idx * 3 + (i % 4)) % 9;
    if (pattern < 6) log[day(-i)] = true;
  }
  return log;
};

const habits: Habit[] = [
  (() => {
    const log = makeLog(0);
    for (let i = 1; i <= 6; i++) log[day(-i)] = true;
    delete log[day(0)];
    return { id: 'h-stretch', name: 'Morning stretch', icon: 'PersonStanding', color: '#ef7a6b', target: 5, schedule: [1, 2, 3, 4, 5, 6, 0], log, createdAt: stamp(-45), kind: 'check' };
  })(),
  (() => {
    const log = makeLog(1);
    log[day(-1)] = true;
    log[day(-2)] = true;
    delete log[day(-3)];
    delete log[day(0)];
    return { id: 'h-read', name: 'Read 20 pages', icon: 'BookOpen', color: '#8b5cf6', target: 5, schedule: [1, 2, 3, 4, 5, 6, 0], log, createdAt: stamp(-45), kind: 'check' };
  })(),
  (() => {
    const base = makeLog(2);
    const log: HabitLog = {};
    Object.keys(base).forEach((k, i) => { log[k] = 8 + (i % 3); });
    for (let i = 0; i <= 9; i++) log[day(-i)] = 8 + (i % 2);
    log[day(-1)] = 5;
    delete log[day(0)];
    return { id: 'h-water', name: 'Drink 8 glasses of water', icon: 'Droplets', color: '#4f6ef7', target: 7, schedule: [1, 2, 3, 4, 5, 6, 0], log, createdAt: stamp(-45), kind: 'count', countTarget: 8 };
  })(),
  (() => {
    const log: HabitLog = makeLog(3);
    log[day(-2)] = false;
    log[day(-1)] = false;
    delete log[day(0)];
    return { id: 'h-phone', name: 'No phone after 10pm', icon: 'Moon', color: '#0e9f76', target: 5, schedule: [1, 2, 3, 4, 5, 6, 0], log, createdAt: stamp(-45), kind: 'check', defaultDone: true };
  })(),
  (() => {
    const log: HabitLog = {};
    for (let i = 1; i <= 30; i++) {
      const pattern = (i * 3 + 1) % 7;
      if (pattern < 3) log[day(-i)] = 15 + (i % 4) * 5;
      else if (pattern === 3) log[day(-i)] = 10;
    }
    log[day(-1)] = 20;
    log[day(-2)] = 15;
    return { id: 'h-walk', name: 'Walk 15 min', icon: 'Footprints', color: '#0e9f76', target: 5, schedule: [1, 2, 3, 4, 5, 6, 0], log, createdAt: stamp(-45), kind: 'duration', durationTarget: 15 };
  })(),
  (() => {
    const log: HabitLog = {};
    [-1, -3, -6, -8, -10, -13, -15, -17, -20, -22, -24, -27, -29, -31, -34].forEach((n) => { log[day(n)] = true; });
    return { id: 'h-gym', name: 'Gym sessions', icon: 'Dumbbell', color: '#d98a12', target: 3, schedule: [1, 2, 3, 4, 5, 6, 0], log, createdAt: stamp(-45), kind: 'check', period: 'weekly' };
  })(),
  (() => {
    const log: HabitLog = {};
    [-4, -18, -25, -39, -52].forEach((n) => { log[day(n)] = true; });
    return { id: 'h-books', name: 'Finish a book', icon: 'BookOpen', color: '#db4b8a', target: 2, schedule: [1, 2, 3, 4, 5, 6, 0], log, createdAt: stamp(-60), kind: 'check', period: 'monthly' };
  })(),
];

const nextNewYear = (() => {
  const d = new Date(now.getFullYear() + 1, 0, 1);
  if (now.getMonth() === 0 && now.getDate() === 1) d.setFullYear(now.getFullYear());
  return dateKey(d);
})();

const countdowns: CountdownEvent[] = [
  { id: 'c-lisbon', title: 'Trip to Lisbon', date: day(24), color: '#ef7a6b', note: 'Eight days of pastel streets, custard tarts, and no laptops.' },
  { id: 'c-launch', title: 'Q4 launch day', date: day(14), time: '10:00', color: '#4f6ef7', note: 'The brief becomes real. Deep breath, then ship.' },
  { id: 'c-mom', title: "Mom's birthday", date: day(39), color: '#8b5cf6', note: 'Book the ceramics workshop and wrap the gift early.' },
  { id: 'c-newyear', title: "New Year's Day", date: nextNewYear, color: '#0e9f76', note: 'A fresh page, a long walk, and three gentle intentions.' },
];

const filters: CustomFilter[] = [
  { id: 'f-high', name: 'High priority', priority: 'high', tags: [], listIds: [], due: 'any', status: 'active' },
  { id: 'f-week', name: 'This week', priority: 'any', tags: [], listIds: [], due: 'week', status: 'active' },
  { id: 'f-deep', name: 'Deep work', priority: 'any', tags: ['deep-work'], listIds: [], due: 'any', status: 'active' },
];

const pomodoro = (id: string, minutes: number, offset: number, startH: number, startM: number, taskId?: string): FocusSession => {
  const startMs = addDays(now, offset);
  startMs.setHours(startH, startM, 0, 0);
  const endMs = new Date(startMs.getTime() + minutes * 60_000);
  return {
    id,
    minutes,
    taskId,
    kind: 'pomodoro',
    startedAt: startMs.toISOString(),
    endedAt: endMs.toISOString(),
    segments: [{ start: startMs.toISOString(), end: endMs.toISOString() }],
  };
};

const isoAt = (offset: number, h: number, m: number): string => {
  const d = addDays(now, offset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

const focusSessions: FocusSession[] = [
  pomodoro('fs-1', 25, -1, 10, 5),
  pomodoro('fs-2', 25, -1, 10, 40),
  pomodoro('fs-3', 50, -1, 14, 30, 't-launch-brief'),
  {
    id: 'fs-flow-1',
    minutes: 75,
    taskId: 't-case-study',
    kind: 'stopwatch',
    startedAt: isoAt(-1, 13, 0),
    endedAt: isoAt(-1, 14, 25),
    segments: [
      { start: isoAt(-1, 13, 0), end: isoAt(-1, 13, 50) },
      { start: isoAt(-1, 14, 0), end: isoAt(-1, 14, 25) },
    ],
  },
  pomodoro('fs-4', 25, -2, 9, 20),
  pomodoro('fs-5', 25, -3, 13, 45),
  pomodoro('fs-6', 50, -4, 9, 10),
  pomodoro('fs-7', 25, -5, 16, 15),
  pomodoro('fs-8', 25, -6, 9, 5),
];

const boards: KanbanBoard[] = [
  {
    id: 'board-launch',
    name: 'Product launch',
    description: 'Everything that must ship before launch day.',
    createdAt: stamp(-12),
    columns: [
      { id: 'col-backlog', title: 'Backlog', color: '#64748b' },
      { id: 'col-progress', title: 'In progress', color: '#4f6ef7' },
      { id: 'col-review', title: 'Review', color: '#d98a12' },
      { id: 'col-done', title: 'Done', color: '#0e9f76' },
    ],
  },
  {
    id: 'board-studio',
    name: 'Studio pipeline',
    description: 'Side projects moving from idea to published work.',
    createdAt: stamp(-10),
    columns: [
      { id: 'col-ideas', title: 'Ideas', color: '#8b5cf6' },
      { id: 'col-making', title: 'Making', color: '#0e9f76' },
      { id: 'col-shipped', title: 'Shipped', color: '#4f6ef7' },
    ],
  },
];

const monthDayKey = (dayOfMonth: number): string => {
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(Math.max(1, dayOfMonth), Math.min(now.getDate(), lastDay));
  return dateKey(new Date(now.getFullYear(), now.getMonth(), safeDay));
};

const classDefs: { cls: Omit<ClassInfo, 'createdAt'>; status: (i: number) => ClassMark }[] = [
  {
    cls: { id: 'cls-math', name: 'Circuit Analysis', professor: 'Dr. Maya Chen', contact: 'maya.chen@campus.edu · +1 (555) 014-2280', office: 'Room 304, Engineering Hall', color: '#4f6ef7', days: [1, 3], critical: 75, startDate: day(-56) },
    status: (i) => (i % 3 === 2 ? 'absent' : i % 11 === 5 ? 'cancelled' : 'present'),
  },
  {
    cls: { id: 'cls-physics', name: 'Electromagnetics', professor: 'Prof. Daniel Ortiz', contact: 'd.ortiz@campus.edu · +1 (555) 014-3391', office: 'Lab 2B, Engineering Hall', color: '#0e9f76', days: [2, 4], critical: 75, startDate: day(-56) },
    status: (i) => (i % 10 === 7 ? 'absent' : i % 13 === 4 ? 'cancelled' : 'present'),
  },
  {
    cls: { id: 'cls-design', name: 'Digital Logic Design', professor: 'Prof. Aisha Rahman', contact: 'aisha.rahman@campus.edu · +1 (555) 014-7712', office: 'Lab 5, Engineering Hall', color: '#8b5cf6', days: [5], critical: 80, startDate: day(-56) },
    status: (i) => (i % 11 === 6 ? 'cancelled' : 'present'),
  },
];

const classes: ClassInfo[] = classDefs.map(({ cls }) => ({ ...cls, createdAt: stamp(-60) }));

const classRecords: ClassRecord[] = (() => {
  const records: ClassRecord[] = [];
  let rid = 0;
  classDefs.forEach(({ cls, status }) => {
    let index = 0;
    for (let offset = -56; offset <= 0; offset++) {
      const key = day(offset);
      if (!cls.days.includes(parseKey(key).getDay())) continue;
      index += 1;
      if (offset === 0) continue; // Leave today's classes open for the user to answer.
      records.push({ id: `cr-${++rid}`, classId: cls.id, date: key, status: status(index), kind: 'regular' });
    }
  });
  return records;
})();

const currentMonthStamp = (dayOfMonth: number, hour = 9): string => {
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const d = new Date(now.getFullYear(), now.getMonth(), Math.min(Math.max(1, dayOfMonth), Math.min(now.getDate(), lastDay)), hour, 0, 0, 0);
  return d.toISOString();
};

const transactions: Transaction[] = [
  { id: 'tx-salary', type: 'income', amount: 4200, category: 'Salary', date: monthDayKey(1), note: 'Monthly salary', createdAt: currentMonthStamp(1, 8) },
  { id: 'tx-rent', type: 'expense', amount: 1350, category: 'Housing', date: monthDayKey(2), note: 'Apartment rent', createdAt: currentMonthStamp(2, 9) },
  { id: 'tx-groceries', type: 'expense', amount: 84.6, category: 'Food', date: monthDayKey(5), note: 'Weekly groceries', createdAt: currentMonthStamp(5, 18) },
  { id: 'tx-freelance', type: 'income', amount: 780, category: 'Freelance', date: monthDayKey(6), note: 'Brand workshop invoice', createdAt: currentMonthStamp(6, 11) },
  { id: 'tx-dining', type: 'expense', amount: 38.5, category: 'Food', date: monthDayKey(8), note: 'Dinner with Maya', createdAt: currentMonthStamp(8, 20) },
  { id: 'tx-transport', type: 'expense', amount: 42, category: 'Transport', date: monthDayKey(9), note: 'Metro and taxi', createdAt: currentMonthStamp(9, 8) },
  { id: 'tx-subs', type: 'expense', amount: 15.99, category: 'Bills', date: monthDayKey(10), note: 'Music and cloud storage', createdAt: currentMonthStamp(10, 7) },
  { id: 'tx-coffee', type: 'expense', amount: 12.4, category: 'Food', date: monthDayKey(11), note: 'Coffee beans', createdAt: currentMonthStamp(11, 10) },
  { id: 'tx-course', type: 'expense', amount: 65, category: 'Learning', date: monthDayKey(13), note: 'TypeScript course', createdAt: currentMonthStamp(13, 19) },
  { id: 'tx-utilities', type: 'expense', amount: 96.2, category: 'Bills', date: monthDayKey(15), note: 'Electricity and internet', createdAt: currentMonthStamp(15, 9) },
  { id: 'tx-gift', type: 'expense', amount: 45, category: 'Shopping', date: monthDayKey(16), note: 'Birthday gift for Mom', createdAt: currentMonthStamp(16, 16) },
  { id: 'tx-book', type: 'expense', amount: 22.5, category: 'Learning', date: monthDayKey(17), note: 'Design book', createdAt: currentMonthStamp(17, 12) },
];

const wishlist: WishItem[] = [
  { id: 'wish-headphones', name: 'Noise-cancelling headphones', target: 320, saved: 180, color: '#4f6ef7', note: 'For focused writing sessions.', createdAt: stamp(-20) },
  { id: 'wish-ceramics', name: 'Ceramics weekend course', target: 180, saved: 95, color: '#ef7a6b', note: 'Two-day wheel throwing class in spring.', createdAt: stamp(-14) },
  { id: 'wish-lisbon', name: 'Lisbon trip fund', target: 900, saved: 420, color: '#0e9f76', note: 'Flights, stay, and a few custard tarts.', createdAt: stamp(-30) },
];

const loans: LoanItem[] = [
  { id: 'loan-1', direction: 'lent', item: 'The Design of Everyday Things', person: 'Jamie Lee', description: 'Paperback, with my notes in chapter 3.', date: day(-12), returned: false, createdAt: stamp(-12) },
  { id: 'loan-2', direction: 'borrowed', item: 'DSLR camera', person: 'Sam Rivera', description: 'For the studio shoot. Return after the weekend.', date: day(-4), returned: false, createdAt: stamp(-4) },
  { id: 'loan-3', direction: 'lent', item: 'Camping tent', person: 'Priya Shah', date: day(-30), returned: true, returnedAt: stamp(-20), createdAt: stamp(-30) },
];

const diaries: DiaryEntry[] = [
  {
    id: 'diary-1',
    date: day(0),
    title: 'A quiet start',
    font: 'serif',
    color: '#1b2033',
    style: 'card',
    images: [],
    createdAt: stamp(0, 8, 10),
    updatedAt: stamp(0, 8, 10),
    content: `A slow morning with coffee and the window open. The street is still waking up.\n\n## Today's intention\n- [x] Write for 30 minutes\n- [ ] Walk before lunch\n\n> Small steps, kept gently, become a direction.\n\nA small equation for the day: $E = mc^2$. And a bigger one:\n\n$$\\int_0^1 x^2 \\, dx = \\frac{1}{3}$$\n\nMy energy today is about $\\frac{3}{5}$ of a full tank, and that is enough.`,
  },
  {
    id: 'diary-2',
    date: day(-2),
    title: 'Notes from the studio',
    font: 'sans',
    color: '#3a55d9',
    style: 'sticker',
    images: [],
    createdAt: stamp(-2, 20, 15),
    updatedAt: stamp(-2, 20, 15),
    content: `Sketching the case study layout. Three rules I want to keep:\n\n- Lead with the **outcome**\n- Show the *messy middle*\n- End with what I would change\n\nThe golden ratio for the grid: $\\varphi = \\frac{1 + \\sqrt{5}}{2} \\approx 1.618$\n\n1. Pick the best screenshots\n2. Write the story in one page\n3. Ask Jamie for a read`,
  },
];

export const defaultSettings: Settings = {
  theme: 'light',
  accent: 'indigo',
  dailyReminderOn: true,
  dailyReminder: '09:00',
  notificationSound: true,
  weekStartsOn: 1,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  compact: false,
  focusMinutes: 25,
  shortBreak: 5,
  longBreak: 15,
  longBreakEvery: 4,
  autoStartNext: false,
  timerSound: 'chime',
  reminderSound: 'soft',
  dndOnFocus: false,
  showSeconds: true,
  timeline: { tasks: true, focus: true, events: true, habits: true, countdowns: true },
  showTaskDetails: false,
  hideCompletedInTimeline: false,
  activeStart: '07:00',
  activeEnd: '23:00',
  collapseInactive: false,
  widgetTheme: 'simple',
  widgetDye: 'blue',
  widgetTone: 'light',
  widgetOpacity: 100,
  widgetRadius: 24,
  widgetFontScale: 1,
  widgetDensity: 'comfortable',
  widgetAccentBar: true,
  widgetDetails: true,
  widgetQuickActions: true,
};

export function createSeedData(): AppData {
  return {
    version: APP_VERSION,
    lists,
    tasks,
    habits,
    countdowns,
    filters,
    boards,
    classes,
    classRecords,
    transactions,
    wishlist,
    loans,
    diaries,
    diaryFonts: [],
    diaryFiles: [],
    focusSessions,
    calendarFeeds: [],
    collaborators,
    currentUserId: 'u-alex',
    settings: { ...defaultSettings },
    profile: { name: 'dtblocker', email: 'dtblocker@tempo.app', phone: '', bio: 'College student studying Electrical Engineering.', location: '', school: 'State University', major: 'Electrical Engineering', hobbies: '', notes: '', updatedAt: new Date().toISOString() },
  };
}
