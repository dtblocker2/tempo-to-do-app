import {
  CalendarDays,
  GanttChartSquare,
  HandCoins,
  ListChecks,
  NotebookPen,
  SquareKanban,
  Timer,
  TrendingUp,
  UserCheck,
  UserRound,
  Wallet,
  Keyboard,
  Settings2,
  Smartphone,
} from 'lucide-react';

const SECTIONS: { title: string; icon: typeof ListChecks; items: string[] }[] = [
  {
    title: 'Tasks',
    icon: ListChecks,
    items: [
      'Add a task with the Add a task button or press N. Type dates and times in plain words, like “Call Sam tomorrow 3pm !high #work”.',
      'Quick add understands today, tomorrow 3pm, every Friday, !high priority, #tag, @List and for 45m.',
      'Click the checkbox on a task to complete it. Completed tasks move to the Completed group.',
      'Use the View menu next to the page title to switch between List, Board and Timeline.',
      'Use the Sort menu in List view to change the order.',
      'Mark a task as won’t do with the ban button. Clear completed or won’t do from the group header. Clearing won’t do asks “Don’t surrender, soldier” first.',
      'Groups for Overdue, Today, Tomorrow, Upcoming and No date keep your day clear.',
      'Open a task to add notes, subtasks, attachments, reminders, repeat rules, location reminders and comments.',
      'A saved filter combines a few rules into a view that updates itself. Shared list members and assignments stay on this device.',
    ],
  },
  {
    title: 'Calendar',
    icon: CalendarDays,
    items: [
      'Use the View menu next to “Calendar” to pick Month, Week, 3 days, Day or Agenda.',
      'Timeline layers switch tasks, focus records, events, habits and countdowns on or off. Task blocks use the list colour, pomodoro records are violet, and stopwatch records are teal. Month view shows tasks only.',
      'Click a day in Month view to open that day.',
      'In Week, 3 days and Day views, click the checkbox inside a task block to complete it. Month view chips have no checkbox.',
      'In Day view, drag a task block up or down to move it in time. Pull the bottom edge to change its duration.',
      'Very short blocks show the task name above the block. Short blocks hide notes; longer blocks show notes.',
      'Click Layers to choose what appears: tasks, focus, events, habits and countdowns.',
      'Every calendar view fills the screen below the top bar and scrolls inside its own frame.',
    ],
  },
  {
    title: 'Timeline view',
    icon: GanttChartSquare,
    items: [
      'Drag a bar left or right to move its dates.',
      'Drag the right edge of a bar to change how long the task takes.',
      'Short bars show the task name above the bar so the name is never hidden.',
      'Long bars also show a short description from the task notes.',
      'Click the checkbox on a bar to complete the task.',
    ],
  },
  {
    title: 'Focus timer',
    icon: Timer,
    items: [
      'Pomodoro, short break, long break and stopwatch live in one card.',
      'Click Pop out to open the timer in a small separate window. Allow pop-ups if your browser blocks it.',
      'Stopwatch stops save a flow record to the timeline. A record longer than 1 hour opens a dialog so you can keep all of it or cut an interval.',
      'Paused time is removed from every record. A long break follows the number of focus sessions set in Tune.',
      'Use Tune to change focus and break lengths and to choose how many focus sessions earn a long break.',
    ],
  },
  {
    title: 'Habits & goals',
    icon: ListChecks,
    items: [
      'Daily habits can be single click, count each day, or duration each day. Goals are weekly, monthly or yearly.',
      'Set a custom unit, for example 2 L per day. Each day Tempo asks how many L you did.',
      'Default-done habits count every scheduled day unless you mark one missed.',
      'Tap a day circle to log it. Tap a done circle again to undo or edit the amount.',
      'Duration habits without a unit open a minute editor with +5, +10, +15 and +30 buttons.',
      'Goals count how many times you log them in the period. They are separate from daily habits.',
    ],
  },
  {
    title: 'Attendance',
    icon: UserCheck,
    items: [
      'A course is a subject. A session is one meeting of that course.',
      'Add a course with its meeting days, professor, contact, office and critical attendance level.',
      'Mark each session attended, missed or cancelled. Cancelled sessions do not count.',
      'Add an extra session for a surprise class. Reschedule a session to move it; the original day is cancelled.',
      'Attendance is attended sessions divided by held sessions.',
      'Add marks with gained, out of and weightage. Total score is sum of (gained ÷ out of × weight) divided by total weight, so 140 or 150 total weight works.',
      'Edit or delete any mark with the pencil and bin buttons.',
    ],
  },
  {
    title: 'Diary',
    icon: NotebookPen,
    items: [
      'Click any card to edit it. Cards show the rendered entry.',
      'The grid loads 24 entries at a time to keep the page light. Use “Show more entries” for older ones.',
      'Markdown, LaTeX maths, images and PNG backgrounds are supported.',
      'Import your own font files (.ttf, .otf, .woff, .woff2) and pick them in the Font menu.',
      'Click Draw to draw on a canvas with pen, pencil, crayon, water colour, charcoal, highlighter or eraser. Change colour, opacity and size. Slow strokes are thick and fast strokes are thin.',
      'Markdown shows on the left as you write on the right.',
      'Export the whole diary as HTML or Markdown. If a PIN is set, Tempo asks for it first.',
    ],
  },
  {
    title: 'Money, countdowns & loans',
    icon: Wallet,
    items: [
      'Money: add income and expenses. Monthly totals follow this month while balance and wishlist show all time.',
      'Countdowns: add moments with date, time, colour, note and repeat.',
      'A moment in the past shows days since it happened. A repeating moment counts down to its next date.',
      'Pin or follow a specific countdown from its home-screen widget instead of the nearest one.',
      'Borrowed & lent: track items with a photo and mark them returned when they come home.',
    ],
  },
  {
    title: 'Kanban tasker',
    icon: SquareKanban,
    items: [
      'Create boards for any project and add your own columns.',
      'Drag cards between columns to update them. Click a card to open the task.',
    ],
  },
  {
    title: 'Statistics',
    icon: TrendingUp,
    items: [
      'Shows completed tasks, focus minutes, habit check-ins and other quiet patterns.',
      'No scores to chase — just patterns to notice.',
    ],
  },
  {
    title: 'My account',
    icon: UserRound,
    items: [
      'Save your personal details like a diary page: contact, birthday, school, hobbies and notes.',
      'Everything stays in this browser.',
    ],
  },
  {
    title: 'Home-screen widgets',
    icon: Smartphone,
    items: [
      'Widgets: Today tasks, Habits, Countdown, Today timeline, Money left, Goals, Task list and Week heatmap.',
      'When a Countdown widget is added to the home screen, it shows “Select countdown to follow”. Tap it and pick a countdown.',
      'Each Countdown widget keeps its own countdown. Add a second widget and pick a different countdown to follow both at the same time.',
      'Tap Change on a Countdown widget to make it follow another countdown. Removing a widget removes only its own choice.',
      'Each Task list widget keeps its own list or filter. Tap Change on the widget to pick a list, a built-in filter (All tasks, Today, Overdue, Next 7 days, High priority, No date, Completed) or one of your smart filters. Add two Task list widgets to show two different lists side by side. The global style settings apply to all of them. Tap a row or the title to open that same list or filter in Tempo. The picker marks the choice the widget uses now.',
      'Other widgets have a Change button too. Habits: all habits or only the ones not done. Timeline: all items, tasks, events, focus sessions, countdowns or habits. Goals: all goals or one goal. Money: show or hide the free balance. Heatmap: last 7 or last 30 days.',
      'A check tap on a widget takes effect at once. The task moves to the right group, smart filters update, and habit heatmap days and goal counts change with it.',
      'Widgets read the next day saved by Tempo, so they show the new day after midnight without opening the app. After two days without opening Tempo they ask you to refresh.',
      'Resize a supported widget to show more rows.',
      'A one-off moment in the past shows days since the event. A repeating moment counts down to its next occurrence.',
      'Themes for all widgets: Minimalist, Brutalist and Simple. Choose one in Settings → Widgets.',
      'Each theme works with 12 Minecraft dye colours: White, Orange, Magenta, Light blue, Yellow, Lime, Pink, Gray, Cyan, Purple, Blue and Red.',
      'Fine-tune every widget in Settings → Widgets: Light, Dark or Auto tone, background opacity from clear to solid, corner roundness, text size, row spacing, the top colour bar, details and quick action buttons. A live preview shows the result.',
      'Widget colours, theme, dye and layout update after Tempo saves data. Widgets refresh on their own schedule too.',
    ],
  },
  {
    title: 'Android app',
    icon: Smartphone,
    items: [
      'The Today widget shows today and overdue tasks. Tap the circle to complete a task, or tap + Add to add one quickly. The Today timeline widget shows today’s tasks, focus sessions, events, habits and countdowns in time order. Timed items come first, then all-day items. Resize the widget to show more rows. Tap a row to open the Calendar. Tap the +N more line to open the Calendar too. After midnight the widget shows the new day. After two days without opening Tempo it asks you to refresh.',
      'On Android, task reminders, the daily planning nudge and the focus timer alarm are scheduled on your phone, so they arrive even when Tempo is closed.',
      'Reminder notifications have Mark done and Snooze 10 min buttons. “Keep reminding” repeats every minute.',
      'Location reminders check within 300 m while Tempo is open.',
      'Turn on exact alarms in Settings → Reminders, or in Android’s Alarms & reminders settings, so reminders fire at the exact minute.',
      'Email delivery and cloud push need a server. This local build does not send them. Shared lists are stored on this device; live cloud sync is not connected.',
      'Tap the mic to add a task by voice. In the Android app Tempo asks for microphone permission the first time, then opens the phone speech recognizer. Try: “Add buy milk to Personal list tomorrow 6pm high priority”, “Remind me to call Mom Friday at 5pm”, or “Add task to Work list: send invoice for half an hour”. You can say the list name with “to … list”, a date and time, high, medium or low priority, tags with “tag …”, a duration with “for 30m”, and repeats like “every week”. In a browser, voice uses browser speech recognition; Chrome and Edge work best.',
    ],
  },
  {
    title: 'Data & settings',
    icon: Settings2,
    items: [
      'Export all data saves tasks, lists, habits, classes, diary entries, money records, loans, focus history and settings as one JSON file. Import it on another device; import replaces the current workspace.',
      'Reset restores the original sample workspace. Clear all data removes everything except settings and leaves an empty Inbox.',
      'Diary pictures, drawings, attachments and fonts are kept in a larger storage area on the device. The main save holds only short links to them, so Tempo does not fill the 5 MB browser storage area. Open Settings → Data & backup to see the storage meter and clean unused files.',
      'Set a PIN in Settings to lock Tempo. The PIN is stored as a hash on this device. Use the lock button in the sidebar to lock it now. Diary export also asks for the PIN.',
      'Use 4 to 8 digits for the PIN. There is no recovery if you forget it. Clearing browser data removes the lock, but it also removes the data in this browser.',
      'Change theme, accent colour, widget theme and dye, compact density, week start and time zone in Settings.',
      'Timeline layer settings choose what appears on Calendar day, week, 3-day and agenda views. Show task description and subtasks works in Day and Agenda views.',
      'Choose the light that suits your desk: Light is warm and airy, Dark is soft on the eyes. Accent colour is used for buttons, highlights and the logo. Week start, time zone and compact density control dates and spacing.',
    ],
  },
  {
    title: 'Keyboard shortcuts',
    icon: Keyboard,
    items: [
      'N new task · T Today · C Calendar · F Focus · H Habits · M Kanban · A Attendance · B Money · D Countdowns · E Diary · L Loans · S Statistics.',
      'Ctrl or Cmd + K opens search and commands. Esc closes a dialog or task panel.',
      'Press ? to open the full shortcut list.',
    ],
  },
];

export function GuideView() {
  return (
    <div className="tool-page guide-view">
      <header className="page-head page-head-plain">
        <div className="page-head-text">
          <h1 className="page-title">Guide</h1>
        </div>
      </header>
      <div className="guide-grid">
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <section key={section.title} className="guide-card panel">
              <h2 className="guide-card-title"><span className="guide-card-icon"><Icon size={17} /></span>{section.title}</h2>
              <ul className="guide-list">
                {section.items.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
