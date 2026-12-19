# Tempo

Tempo is a free planner app for everyone. It helps you manage tasks, calendar, habits, money, diary, and more, like a TickTick-style app you can use every day.

## What Tempo Does

- Tasks and to-dos with priorities, tags, and due dates
- Calendar and timeline views
- Habits and routines
- Money tracking with INR formatting
- Diary entries with file attachments, view, and annotate
- Focus timer, kanban board, countdowns, attendance, and loans
- Home-screen widgets
- Stats and reports

## Who It Is For

Tempo is for anyone who wants a simple, all-in-one planner on their Android phone. It is free to use.

## Tech Stack

- Capacitor 7
- React 19
- TypeScript
- Vite

## Get the App

A signed debug APK is built at `Tempo-debug.apk` in the project root folder.

## Build From Source

1. Install dependencies:

   ```
   npm install
   ```

2. Build the web app:

   ```
   npm run build
   ```

3. Sync to Android:

   ```
   npx cap sync android
   ```

4. Build the APK (from `project/android`):

   ```
   GRADLE_USER_HOME=/tmp/gradlehome ./gradlew assembleDebug
   ```

5. Find the APK at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Project Layout

- `src/` - React app source
- `android/` - Capacitor Android project
- `dist/` - Built web assets

## Notes

- Data is stored on the device.
- PDF annotation currently opens the first page only.
- Visuals were checked in a browser; test on a real device for final polish.

## License

Free for everyone to use.