# Tempo

Tempo is a free planner app that works like TickTick.

**Who Tempo is for**

Tempo is only for two groups of people:

- Students who cannot buy TickTick because they have no personal payment method.
- People who genuinely cannot afford TickTick.

**If you are not in these groups, please buy TickTick.** TickTick is the real app. Your payment supports its team to keep improving it.

You can still use Tempo to find bugs and to ask for new features. Your feedback is welcome.

Tempo can run on Android as a real app. It can also run in a browser.

---

## Features

### Tasks

- Quick add: type plain words like `Call Sam tomorrow 3pm !high #work`.
- Quick add understands `today`, `tomorrow 3pm`, `every Friday`, `!high`, `#tag`, `@List` and `for 45m`.
- Views: List, Board and Timeline.
- Groups: Overdue, Today, Tomorrow, Upcoming and No date.
- Today smart list shows what needs your attention now.
- Repeat tasks: daily, weekly, monthly, weekdays in a week, or every Monday.
- Task history shows what you completed, skipped, moved or marked as won't do.
- Drag tasks in List view to set your own order.
- Copy a task to another day from the task menu.
- Open a task for notes, subtasks, attachments, reminders, repeat rules, location reminders and comments.
- Mark a task as won't do with the ban button. Clear done or won't do tasks from a group header.
- Save a filter to make a view that updates itself.
- Add tasks by voice on Android and in Chrome or Edge.

### Calendar

- Views: Month, Week, 3 days, Day and Agenda.
- Swipe left or right in 3-day and Week views to move through time.
- Long press empty time to create a task on that interval. Works in Day, 3-day and Week grids.
- Long press a task block to open quick actions.
- Drag a task block in Day view to move it. Pull the bottom edge to change its length.
- Overlap warnings: tasks that overlap get a dashed red outline and a warning icon.
- Jump to now button scrolls the timeline to the current time.
- Collapse inactive hours to show only your active start and end time in the grid.
- Layers choose what shows: tasks, focus, events, habits and countdowns.
- Completed tasks hide when "Hide completed in timeline" is on.
- Agenda loads 7 days first, then more on request.
- Priority colours and list colours mark each task block.

### Timeline view

- Drag a bar left or right to move its dates.
- Drag the right edge to change how long the task takes.
- Click the checkbox on a bar to complete the task.

### Focus timer

- Pomodoro, short break, long break and stopwatch in one card.
- Break reminders tell you when to rest. Pick rain, bell or other soft sounds.
- Full screen timer mode. The seconds setting shows or hides seconds.
- Stopwatch stops save a flow record to the timeline.
- A record longer than 1 hour asks you to keep all or cut an interval.
- Focus sessions list shows each day's sessions.
- Focus streak counts your focus days in Statistics.
- Tune changes focus length, break length, long break sessions and sounds.

### Habits and goals

- Habit types: single click, count each day, or duration each day.
- Goals: weekly, monthly or yearly, with a custom unit like `2 L per day`.
- Tap a day circle to log it. Tap again to undo or edit the amount.
- Add a note to any habit day.
- Pause a habit, then resume it later. Paused habits leave active lists and statistics.
- Weekly review panel helps you look back at the week.
- Weekly, monthly and yearly goal statistics are in the Statistics tab.

### Attendance

- Add courses with meeting days, professor, contact, office and critical attendance level.
- Mark sessions attended, missed or cancelled. Add extra sessions. Reschedule sessions.
- Attendance = attended sessions / held sessions.
- Add marks with gained, out of and weightage. Edit or delete them.

### Diary

- Markdown, LaTeX maths, images and PNG backgrounds.
- Drawing canvas with pen, pencil, crayon, water colour, charcoal, highlighter, eraser, shapes, bucket fill, layers, rectangle and lasso select.
- Import your own fonts and pick them in the Font menu.
- Tags on entries and a tag filter.
- "On this day" shows entries from past years.
- Full-text search finds words inside entries.
- Lock an entry as private. Locked entries hide their content and stay out of search.
- Photo viewer shows portrait and landscape photos without cropping.
- Select many entries to delete them at once.
- Export the whole diary as HTML or Markdown.

### Money

- Add income and expenses. Monthly totals follow this month. Balance shows all time.
- Monthly budgets with progress bars. A bar turns red when you go over the limit.
- Wishlist: track saved amount, then log a wish as an expense in one tap.
- Export records as CSV.

### Countdowns and loans

- Countdowns with date, time, colour, note, repeat and home-screen widgets.
- Borrowed and lent items with photos and a returned mark.

### Kanban

- Boards with custom columns. Drag cards between columns.

### Statistics

- Completed tasks, focus minutes, habit check-ins, focus streak, goal progress and task history.
- Heatmap and trend views show patterns over time.

### Home-screen widgets

- Widgets: Today tasks, Habits, Countdown, Today timeline, Money left, Goals, Task list and Week heatmap.
- Three widget themes (Minimalist, Brutalist, Simple) with 12 dye colours.
- On Android, the Today widget shows today and overdue tasks. Complete them or add a new task from the widget.
- Resize the widget to show more rows.
- On Android, reminders, the daily planning nudge and the focus timer alarm run on your phone.
- Reminder buttons: Mark done, Snooze 10 min. "Keep reminding" repeats every minute.
- Location reminders check within 300 m while Tempo is open.

### Data and settings

- Backup and restore: export all data as one JSON file, then import it on any device.
- Clear all data leaves an empty Inbox. Reset restores the sample workspace.
- Set a PIN lock. The PIN is stored as a hash on this device. There is no recovery if you forget it.
- Light and dark theme, accent colour, compact density, week start and time zone.
- Active hours setting controls which hours show in the calendar.
- Settings search box finds any setting fast.
- Welcome tour shows on first open.

### Keyboard shortcuts

- `N` new task, `T` Today, `C` Calendar, `F` Focus, `H` Habits, `M` Kanban, `A` Attendance, `B` Money, `D` Countdowns, `E` Diary, `L` Loans, `S` Statistics.
- `Ctrl/Cmd + K` opens search and commands. `Esc` closes a dialog. `?` shows all shortcuts.

---

## Tech Stack

- Capacitor 7
- React 19
- TypeScript
- Vite

## Get the App

A signed debug APK is at `final-release.apk` in the project folder.

## Build From Source

1. `npm install`
2. `npm run build`
3. `npx cap sync android`
4. From `project/android`: `GRADLE_USER_HOME=/tmp/gradlehome ./gradlew assembleDebug`
5. The APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Notes

- All data stays on your device.
- PDF annotation opens the first page only.
- Visuals were checked in a browser. Test on a real device for final polish.
