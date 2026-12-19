import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  consumeLaunchAction,
  consumeSharedText,
  consumeWidgetActions,
  getNotificationPermission,
  initAndroidNotifications,
  isNative,
  onAndroidNotificationAction,
  reminderChannelId,
  requestNotificationPermission,
  saveWidgetSnapshot,
  scheduleAndroidSync,
  sendAndroidConfirmation,
  snoozeTaskReminder,
  soundRaw,
} from '../lib/android';
import { resolveReminderSound } from '../lib/sounds';
import { useStore } from '../lib/store';
import { getTimer, resetTimer, startTimer, switchTimerMode, useTimer } from '../lib/timer';
import { useUi } from '../lib/ui';

/**
 * Runs only inside the Android app. It keeps home-screen widgets and scheduled
 * reminders in sync with the local data, and wires the Android back button.
 */
export function AndroidBridge() {
  const { data, toggleTask, toggleHabit, notify } = useStore();
  const ui = useUi();
  const timer = useTimer();

  const dataRef = useRef(data);
  dataRef.current = data;
  const uiRef = useRef(ui);
  uiRef.current = ui;
  const toggleRef = useRef(toggleTask);
  toggleRef.current = toggleTask;
  const toggleHabitRef = useRef(toggleHabit);
  toggleHabitRef.current = toggleHabit;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  // Keep the widget snapshot fresh while the app is open.
  useEffect(() => {
    if (!isNative()) return;
    const id = window.setTimeout(() => {
      void saveWidgetSnapshot(data);
    }, 250);
    return () => window.clearTimeout(id);
  }, [data]);

  // Keep Android's scheduled task reminders, daily nudge, focus alarm and live
  // timer notification fresh.
  useEffect(() => {
    if (!isNative()) return;
    const id = window.setTimeout(() => {
      void scheduleAndroidSync(data, timer);
    }, 200);
    return () => window.clearTimeout(id);
  }, [data, timer.running, timer.endAt, timer.mode, timer.remaining, timer.elapsed, timer.runStartedAt, timer.taskId]);

  useEffect(() => {
    if (!isNative()) return;
    let disposed = false;
    const handles: PluginListenerHandle[] = [];

    const applyWidgetActions = (actions: Awaited<ReturnType<typeof consumeWidgetActions>>) => {
      // A task can be tapped more than once on the widget before the app opens.
      // Only the final requested state matters, so fold the actions per task.
      const finalState = new Map<string, boolean>();
      for (const action of actions) {
        if (action.type === 'toggle' && action.taskId) {
          if (typeof action.done === 'boolean') finalState.set(action.taskId, action.done);
          else finalState.set(action.taskId, !finalState.get(action.taskId));
        }
      }
      for (const [taskId, done] of finalState) {
        const task = dataRef.current.tasks.find((t) => t.id === taskId);
        if (!task) continue;
        if (task.completed === done) continue;
        toggleRef.current(task.id);
      }
      const latest = dataRef.current;
      const durations = {
        focus: Math.max(1, latest.settings.focusMinutes) * 60,
        short: Math.max(1, latest.settings.shortBreak) * 60,
        long: Math.max(1, latest.settings.longBreak) * 60,
      };
      for (const action of actions) {
        if (action.type === 'habit' && action.habitId) {
          // A widget can queue more than one tick; apply each one so a count habit advances correctly.
          toggleHabitRef.current(action.habitId, action.date || new Date().toISOString().slice(0, 10));
        } else if (action.type === 'timerStop') {
          resetTimer(durations, Math.max(1, latest.settings.longBreakEvery || 4));
        }
      }
    };

    const syncNow = async (consume: boolean) => {
      if (disposed) return;
      if (consume) {
        const actions = await consumeWidgetActions();
        applyWidgetActions(actions);
        const launch = await consumeLaunchAction();
        const currentUi = uiRef.current;
        if (launch.action === 'quickAdd') {
          currentUi.navigate({ kind: 'home' });
          currentUi.openModal({ type: 'quickAdd' });
        } else if (launch.view === 'habits') {
          currentUi.navigate({ kind: 'habits' });
        } else if (launch.view === 'today') {
          currentUi.navigate({ kind: 'home' });
        } else if (launch.view === 'widget-config') {
          currentUi.navigate({ kind: 'countdown' });
          if (launch.widgetId) currentUi.openModal({ type: 'widgetConfig', widgetId: launch.widgetId });
        } else if (launch.view === 'countdown') {
          currentUi.navigate({ kind: 'countdown' });
        } else if (launch.view === 'calendar') {
          currentUi.navigate({ kind: 'calendar' });
        } else if (launch.view === 'focus') {
          currentUi.navigate({ kind: 'focus' });
          if (launch.action === 'startFocus') {
            // One tap on the home-screen widget starts a focus session.
            const now = dataRef.current;
            const durationSet = {
              focus: Math.max(1, now.settings.focusMinutes) * 60,
              short: Math.max(1, now.settings.shortBreak) * 60,
              long: Math.max(1, now.settings.longBreak) * 60,
            };
            if (getTimer().mode !== 'focus') switchTimerMode('focus', durationSet);
            if (!getTimer().running) startTimer(durationSet);
          }
        }
        const sharedText = await consumeSharedText();
        if (sharedText) {
          currentUi.navigate({ kind: 'home' });
          currentUi.openModal({ type: 'quickAdd', defaults: { text: sharedText } });
        }
      }
      if (disposed) return;
      const latestData = dataRef.current;
      await saveWidgetSnapshot(latestData);
      await scheduleAndroidSync(latestData, getTimer());
    };

    const handleAction = async (actionId: string, extra: Record<string, unknown>) => {
      const taskId = typeof extra.taskId === 'string' ? extra.taskId : null;
      if (!taskId) return;
      const task = dataRef.current.tasks.find((t) => t.id === taskId);
      if (!task) return;
      if (actionId === 'done') {
        if (!task.completed) {
          toggleRef.current(taskId);
          notifyRef.current(`Marked done: ${task.title}`, 'success');
        }
      } else if (actionId === 'snooze' || actionId === 'later') {
        const minutes = actionId === 'later' ? 30 : 10;
        const latest = dataRef.current;
        const list = latest.lists.find((l) => l.id === task.listId);
        const sound = resolveReminderSound(list?.reminderSound, latest.settings.reminderSound);
        await snoozeTaskReminder(taskId, minutes, task.title, reminderChannelId(sound), soundRaw(sound));
        notifyRef.current(minutes === 30 ? 'Reminder will return in 30 minutes' : 'Reminder snoozed for 10 minutes');
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncNow(true);
    };

    const boot = async () => {
      await initAndroidNotifications();
      if (disposed) return;
      try {
        const permission = await getNotificationPermission();
        if (permission === 'default' && !localStorage.getItem('tempo.native.asked')) {
          localStorage.setItem('tempo.native.asked', '1');
          const result = await requestNotificationPermission();
          if (result === 'granted') await sendAndroidConfirmation();
        }
      } catch {
        // The user can still enable notifications from Settings.
      }
      await syncNow(true);
    };

    const setupListeners = async () => {
      try {
        const appHandle = await App.addListener('appStateChange', ({ isActive }) => {
          if (isActive) void syncNow(true);
        });
        if (disposed) {
          await appHandle.remove();
          return;
        }
        handles.push(appHandle);

        const backHandle = await App.addListener('backButton', () => {
          const currentUi = uiRef.current;
          if (currentUi.modal) currentUi.closeModal();
          else if (currentUi.selectedTaskId) currentUi.openTask(null);
          else if (currentUi.sidebarOpen) currentUi.setSidebarOpen(false);
          else if (currentUi.goBack()) { /* popped previous section */ }
          else void App.exitApp();
        });
        if (disposed) {
          await backHandle.remove();
          return;
        }
        handles.push(backHandle);

        const actionHandle = onAndroidNotificationAction((actionId, extra) => {
          void handleAction(actionId, extra);
        });
        if (actionHandle) {
          const resolved = await actionHandle;
          if (disposed) {
            await resolved.remove();
            return;
          }
          handles.push(resolved);
        }
      } catch {
        // Not fatal: the app still works without native listeners.
      }
    };

    // The Stop button on the timer notification is handled by a broadcast receiver.
    // Poll while the app is in front so the timer stops even if the shade is open.
    const pollId = window.setInterval(async () => {
      if (disposed || document.visibilityState !== 'visible') return;
      const actions = await consumeWidgetActions();
      if (actions.length > 0) applyWidgetActions(actions);
    }, 2500);

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('tempo-android-resync', onVisible);
    void setupListeners();
    void boot();

    return () => {
      disposed = true;
      window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('tempo-android-resync', onVisible);
      handles.forEach((h) => void h.remove());
    };
  }, []);

  return null;
}

