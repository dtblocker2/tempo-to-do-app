/**
 * Random welcome-back splash messages, in the spirit of a classic title screen.
 * The pool is chosen from how much work is pending or was completed, so the
 * message fits the moment and feels fresh each time the app opens.
 */

export interface WelcomeStats {
  /** Active tasks that are not completed and not marked won't do. */
  pending: number;
  /** Pending tasks whose due date is before today. */
  overdue: number;
  /** Pending tasks due today. */
  dueToday: number;
  /** Tasks completed today. */
  completedToday: number;
  /** Tasks completed in total. */
  completedTotal: number;
}

export type SplashColor = 'yellow' | 'green' | 'aqua' | 'gold' | 'coral' | 'pink' | 'violet' | 'blue' | 'lime' | 'orange' | 'red';

export interface WelcomeSplash {
  text: string;
  color: SplashColor;
}

type SplashEntry = string | ((s: WelcomeStats) => string);

const GENERAL: SplashEntry[] = [
  'Welcome back!',
  'Good to see you again!',
  'Ready when you are!',
  'Let’s make today count!',
  'One thing at a time!',
  'Small steps, big wins!',
  'Your future self says thanks!',
  'Fresh start, fresh focus!',
  'Pick one task and begin!',
  'Progress beats perfection!',
  'You’ve got this!',
  'Start small, finish strong!',
  'Make today a good one!',
  'A little focus goes a long way!',
  'Here we go again!',
  'Time to get things done!',
  'Breathe. Then begin.',
  'One task at a time, friend!',
  'Let’s clear that list!',
  'Show today who’s boss!',
  (s) => (s.pending === 1 ? 'Just one task. You can do it!' : `${s.pending} tasks in sight. Eyes on the next one!`),
  (s) => (s.completedToday > 0 ? `${s.completedToday} done today. Keep the chain going!` : 'A new day, a clean slate!'),
  (s) => (s.dueToday > 0 ? `${s.dueToday} due today. Let’s go!` : 'Nothing due today? Plan ahead!'),
  'Tempo is rooting for you!',
  'You showed up. That counts!',
  'Start the pomodoro and surprise yourself!',
  'Done is better than perfect!',
  'Tiny progress is still progress!',
  'Your list believes in you!',
  'Let’s turn plans into done!',
  'Hello, focus. Nice to meet you!',
  'You’re one task away from a better mood!',
  'Pick the easiest one first!',
  'Five minutes now beats an hour later!',
  'Keep the momentum!',
  'Team You is on the field!',
  'Today is full of possibilities!',
  'Wake up and win!',
];

const CAUGHT_UP: SplashEntry[] = [
  'All clear! Enjoy the calm!',
  'Zero pending tasks. Legend!',
  'Inbox zero, stress zero!',
  'Nothing is due. You earned this!',
  'Clean slate! Time to relax!',
  'Everything is handled. Nice work!',
  'No due tasks. Go touch some grass!',
  'Caught up and thriving!',
  'You are all caught up. Champion!',
  'Empty list, full heart!',
  'Not a single task is chasing you!',
  'Free as a bird!',
  'All done. Take a victory lap!',
  'Look at you, all caught up!',
  'The list is clear. The day is yours!',
  'Nothing left to do. Fancy a walk?',
  'Peace and quiet, well earned!',
  'Caught up! Try adding something fun!',
  'Zero dues, zero blues!',
  'Everything is under control, captain!',
  'You beat the list today!',
];

const LIGHT: SplashEntry[] = [
  'Just a couple of things. Easy!',
  'Light load today. Keep it up!',
  'So close to done. Push on!',
  'A tiny list. A big win awaits!',
  'Almost there. Finish strong!',
  'Two tasks? You can do those in your sleep!',
  'Keep it up, you are nearly free!',
  'Small list, big smile!',
  'Quick wins ahead. Go get them!',
  'A light day. Enjoy the breathing room!',
  'Just a little to go. You got this!',
  'Finish these and relax!',
  'The finish line is right there!',
  'Nearly clear. Don’t stop now!',
  'Easy does it. One by one!',
  'You are so close to a clear list!',
];

const MODERATE: SplashEntry[] = [
  'A solid list. You are on it!',
  'Keep it up, you are doing great!',
  'One by one, that is the way!',
  'Good pace. Keep going!',
  'Plenty to do, plenty of time!',
  'Steady wins today!',
  'A good day’s work is waiting!',
  'Focus mode: engaged!',
  'You have a plan. Work it!',
  'Pick a task and make it vanish!',
  'Half effort is still progress. Full effort is better!',
  'A list is just a map of wins to come!',
  'Small wins add up fast!',
  'Keep moving, you are doing fine!',
  'One pomodoro at a time!',
  'Start with the hardest one? Brave!',
  'Start with the easiest one? Smart!',
  'You’ve handled days like this before!',
  'Today’s list has no chance!',
  'Let’s chip away at it!',
  'Focus, finish, feel great!',
  'Keep it steady and keep it moving!',
  'A bunch to do, but you are tougher!',
  'Roll up your sleeves. Let’s go!',
];

const HEAVY: SplashEntry[] = [
  'Hurry buddy, there is so much to do!',
  'Whoa, big list! One at a time!',
  'So much to do, so little time. Go go go!',
  'Hurry buddy! The list is watching!',
  'Big day ahead. Deep breath, then sprint!',
  'Look at all those tasks. Let’s crush them!',
  'The list is long. Your grit is longer!',
  'Lots to do. Start with one!',
  'Full plate! Grab a fork and dig in!',
  'Busy day! Pomodoro to the rescue!',
  'No time to waste. Let’s move!',
  'So many tasks, so many chances to win!',
  'Hurry buddy, the clock is ticking!',
  'That list is no joke. You still got this!',
  'Charge! One task down, many to go!',
  'Heavy load today. Pace yourself!',
  'A mountain of tasks? Climb it step by step!',
  'Busy, busy! Grab the first task now!',
  'Look at that queue. Be the boss of it!',
  'So much to do. Focus is your superpower!',
  'Let’s go! Future you is cheering loudly!',
  'Many tasks, one priority: the next one!',
  'Hurry buddy, today needs you!',
  'Stack them up and knock them down!',
  'Big list energy. You have big list strength!',
  'Don’t look at the whole list. Just the first line!',
  'So many things. Start anyway!',
  'The pile is high, but so are you!',
];

const OVERDUE: SplashEntry[] = [
  'Some tasks are late. Rescue them!',
  'Overdue tasks need a hero. That’s you!',
  'A few old friends are still waiting!',
  'Late tasks? Reschedule or finish them!',
  'Overdue? No shame. Just start!',
  'Today is a great day to catch up!',
  'Those overdue tasks missed you!',
  'Clear the old, make room for new!',
  'Old tasks are calling. Pick up!',
  'Reschedule what you can’t do today!',
  'A little overdue, a lot of opportunity!',
  'Don’t let overdue tasks pile up more!',
  'Give those late tasks a new date or a check mark!',
  'Late list, clear plan. Let’s go!',
  'Catch up one overdue task at a time!',
];

const PRAISE: SplashEntry[] = [
  'Keep it up! You are on fire!',
  'Look at you go! Keep it up!',
  'Done after done after done!',
  'On a roll! Don’t stop now!',
  'Great work today. Truly!',
  'You are crushing it!',
  'That is the spirit! Keep going!',
  'Wins are stacking up!',
  'Completing like a champion!',
  'Unstoppable today!',
  'Your effort is showing!',
  'Nice work! More wins await!',
  'Proud of your progress!',
  'Momentum is building. Keep it up!',
  'You are making today count!',
  'Tasks are falling like dominoes!',
  'So productive! Save some for tomorrow!',
  'Look at that completion count!',
];

const COLORS: SplashColor[] = ['yellow', 'green', 'aqua', 'gold', 'coral', 'pink', 'violet', 'blue', 'lime', 'orange', 'red'];

/** Pick a fresh message and color that fits the current workload. */
export function pickWelcomeSplash(stats: WelcomeStats, random: () => number = Math.random): WelcomeSplash {
  const pool: SplashEntry[] = [...GENERAL];

  if (stats.pending === 0) {
    pool.push(...CAUGHT_UP, ...CAUGHT_UP);
  } else {
    if (stats.pending <= 2) pool.push(...LIGHT);
    else if (stats.pending >= 10 || (stats.pending >= 6 && stats.overdue >= 3)) pool.push(...HEAVY, ...HEAVY, ...OVERDUE);
    else pool.push(...MODERATE, ...MODERATE);
    if (stats.overdue > 0) pool.push(...OVERDUE, ...OVERDUE, ...OVERDUE);
    if (stats.completedToday >= 5) pool.push(...PRAISE, ...PRAISE, ...PRAISE);
    else if (stats.completedToday > 0) pool.push(...PRAISE, ...PRAISE);
    else if (stats.completedTotal > 0) pool.push(...PRAISE);
  }

  const entry = pool[Math.floor(random() * pool.length)] ?? GENERAL[0];
  const text = typeof entry === 'function' ? entry(stats) : entry;
  const color = COLORS[Math.floor(random() * COLORS.length)] ?? 'yellow';
  return { text, color };
}
