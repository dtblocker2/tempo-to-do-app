import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { AppData } from '../types';
import { dateTime } from './date';
import { DEFAULT_TIMER_SOUND, normalizeSound, resolveReminderSound, SOUND_OPTIONS } from './sounds';
import type { TimerDurations, TimerState } from './timer';
import {
  buildWidgetSnapshot,
  type WidgetAction,
  type WidgetCountdown,
  type WidgetGoal,
  type WidgetHabit,
  type WidgetHeatDay,
  type WidgetMoney,
  type WidgetSnapshot,
  type WidgetTask,
  type WidgetTimelineItem,
} from './widgetSnapshot';

export { buildWidgetSnapshot };
export type {
  WidgetAction,
  WidgetCountdown,
  WidgetGoal,
  WidgetHabit,
  WidgetHeatDay,
  WidgetMoney,
  WidgetSnapshot,
  WidgetTask,
  WidgetTimelineItem,
};

/** True inside the Android (or any Capacitor native) app shell. */
export const isNative = (): boolean => Capacitor.isNativePlatform();

// ---------------------------------------------------------------------------
// Home-screen widgets
// ---------------------------------------------------------------------------

interface TempoWidgetPlugin {
  saveSnapshot(options: { snapshot: string }): Promise<void>;
  consumeActions(): Promise<{ actions: string }>;
  consumeLaunch(): Promise<{ view?: string; action?: string; widgetId?: number }>;
  refresh(): Promise<void>;
  configureWidget(options: { appWidgetId: number; countdownId: string }): Promise<void>;
  configureTaskWidget(options: { appWidgetId: number; taskFilter: string }): Promise<void>;
  getWidgetConfig(options: { appWidgetId: number }): Promise<Record<string, string>>;
  configureWidgetOption(options: { appWidgetId: number; key: string; value: string }): Promise<void>;
  consumeSharedText(): Promise<{ text?: string }>;
}

const TempoWidget = registerPlugin<TempoWidgetPlugin>('TempoWidget');

const pluginReady = (): boolean => isNative() && Capacitor.isPluginAvailable('TempoWidget');

export async function saveWidgetSnapshot(data: AppData): Promise<void> {
  if (!pluginReady()) return;
  try {
    await TempoWidget.saveSnapshot({ snapshot: JSON.stringify(buildWidgetSnapshot(data)) });
  } catch {
    // A widget update must never break the app.
  }
}

export async function refreshWidgets(): Promise<void> {
  if (!pluginReady()) return;
  try {
    await TempoWidget.refresh();
  } catch {
    // ignore
  }
}

export async function consumeWidgetActions(): Promise<WidgetAction[]> {
  if (!pluginReady()) return [];
  try {
    const res = await TempoWidget.consumeActions();
    const parsed = JSON.parse(res.actions || '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((a): a is WidgetAction => !!a && typeof a === 'object' && typeof (a as WidgetAction).type === 'string');
  } catch {
    return [];
  }
}

/** Text another app shared to Tempo (for example a message or a web page). */
export async function consumeSharedText(): Promise<string> {
  if (!pluginReady()) return '';
  try {
    const res = await TempoWidget.consumeSharedText();
    return (res?.text ?? '').trim();
  } catch {
    return '';
  }
}

export async function consumeLaunchAction(): Promise<{ view?: string; action?: string; widgetId?: number }> {
  if (!pluginReady()) return {};
  try {
    const res = await TempoWidget.consumeLaunch();
    return { view: res.view || undefined, action: res.action || undefined, widgetId: res.widgetId || undefined };
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// Voice input
// ---------------------------------------------------------------------------

interface TempoVoicePlugin {
  listen(): Promise<{ text?: string }>;
}

const TempoVoice = registerPlugin<TempoVoicePlugin>('TempoVoice');

export type NativeVoiceResult =
  | { ok: true; text: string }
  | { ok: false; message?: string; cancelled?: boolean };

/**
 * Asks for the microphone permission (first time) and opens the phone's speech
 * recognizer. Returns null on the web or when the native plugin is missing.
 */
export async function listenForSpeech(): Promise<NativeVoiceResult | null> {
  if (!isNative() || !Capacitor.isPluginAvailable('TempoVoice')) return null;
  try {
    const res = await TempoVoice.listen();
    const text = (res?.text ?? '').trim();
    return text ? { ok: true, text } : { ok: false, message: 'I did not catch that. Please try again.' };
  } catch (error) {
    const err = error as { code?: string; message?: string };
    if (err?.code === 'CANCELLED') return { ok: false, cancelled: true };
    if (err?.code === 'PERMISSION_DENIED') {
      return { ok: false, message: 'Microphone permission is needed for voice input. Allow it in phone settings.' };
    }
    return { ok: false, message: err?.message || 'Could not start voice input.' };
  }
}

/** Point one countdown widget instance at a countdown, without touching other instances. */
export async function configureCountdownWidget(appWidgetId: number, countdownId: string): Promise<boolean> {
  if (!pluginReady()) return false;
  try {
    await TempoWidget.configureWidget({ appWidgetId, countdownId });
    return true;
  } catch {
    return false;
  }
}

export interface WidgetConfigValues {
  countdownId?: string;
  taskFilter?: string;
  habitFilter?: string;
  timelineFilter?: string;
  goalId?: string;
  moneyShowFree?: string;
  heatmapDays?: string;
}

/** Saved per-widget choices, so a picker can mark the active option. */
export async function getWidgetConfig(appWidgetId: number): Promise<WidgetConfigValues> {
  if (!pluginReady()) return {};
  try {
    return (await TempoWidget.getWidgetConfig({ appWidgetId })) ?? {};
  } catch {
    return {};
  }
}

/** Save one per-widget option for the Habits, Timeline, Goals, Money or Heatmap widget. */
export async function configureWidgetOption(appWidgetId: number, key: string, value: string): Promise<boolean> {
  if (!pluginReady()) return false;
  try {
    await TempoWidget.configureWidgetOption({ appWidgetId, key, value });
    return true;
  } catch {
    return false;
  }
}

/** Point one task list widget instance at its own list or filter, without touching others. */
export async function configureTaskListWidget(appWidgetId: number, taskFilter: string): Promise<boolean> {
  if (!pluginReady()) return false;
  try {
    await TempoWidget.configureTaskWidget({ appWidgetId, taskFilter });
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Live timer in the notification bar
// ---------------------------------------------------------------------------

interface TempoTimerPlugin {
  show(options: {
    title: string;
    text: string;
    running: boolean;
    countdown: boolean;
    endAt: number;
    elapsedMs: number;
    /** Linked task id. Adds a Done button to the timer notification. */
    taskId?: string;
  }): Promise<void>;
  hide(): Promise<void>;
  getDnd(): Promise<{ granted: boolean; active: boolean }>;
  setDnd(options: { on: boolean }): Promise<{ granted: boolean; active: boolean }>;
  openDndSettings(): Promise<void>;
  getBatteryStatus(): Promise<{ exempt: boolean }>;
  openBatterySettings(): Promise<void>;
}

const TempoTimer = registerPlugin<TempoTimerPlugin>('TempoTimer');

/** True when Tempo has permission to switch Do Not Disturb on and off. */
export async function getDndAccess(): Promise<{ granted: boolean; active: boolean }> {
  if (!isNative() || !Capacitor.isPluginAvailable('TempoTimer')) return { granted: false, active: false };
  try {
    const res = await TempoTimer.getDnd();
    return { granted: !!res.granted, active: !!res.active };
  } catch {
    return { granted: false, active: false };
  }
}

/** Turn Do Not Disturb on or off. Needs the access granted from phone settings. */
export async function setDnd(on: boolean): Promise<{ granted: boolean; active: boolean }> {
  if (!isNative() || !Capacitor.isPluginAvailable('TempoTimer')) return { granted: false, active: false };
  try {
    const res = await TempoTimer.setDnd({ on });
    return { granted: !!res.granted, active: !!res.active };
  } catch {
    return { granted: false, active: false };
  }
}

export async function openDndSettings(): Promise<void> {
  if (!isNative() || !Capacitor.isPluginAvailable('TempoTimer')) return;
  try {
    await TempoTimer.openDndSettings();
  } catch {
    // ignore
  }
}

/** True when Android cannot delay Tempo to save battery. */
export async function getBatteryExempt(): Promise<boolean> {
  if (!isNative() || !Capacitor.isPluginAvailable('TempoTimer')) return false;
  try {
    const res = await TempoTimer.getBatteryStatus();
    return !!res.exempt;
  } catch {
    return false;
  }
}

/** Open the phone screen where Tempo can be excused from battery limits. */
export async function openBatterySettings(): Promise<void> {
  if (!isNative() || !Capacitor.isPluginAvailable('TempoTimer')) return;
  try {
    await TempoTimer.openBatterySettings();
  } catch {
    // The user can still change this in the phone settings.
  }
}

interface TempoFileBackupPlugin {
  saveBackupFile(options: { filename: string; content: string }): Promise<{ uri?: string }>;
}

const TempoFileBackup = registerPlugin<TempoFileBackupPlugin>('TempoFile');

/**
 * Write the automatic backup file to the phone's Downloads/Tempo folder (or the
 * app documents folder on very old Android). Returns false on the web or when
 * the phone refuses the write.
 */
export async function saveBackupFileNative(filename: string, content: string): Promise<boolean> {
  if (!isNative() || !Capacitor.isPluginAvailable('TempoFile')) return false;
  try {
    const res = await TempoFileBackup.saveBackupFile({ filename, content });
    return !!res?.uri;
  } catch {
    return false;
  }
}

export interface TimerNotificationInfo {
  title: string;
  text: string;
  running: boolean;
  /** True for a Pomodoro countdown, false for a stopwatch or a paused timer. */
  countdown: boolean;
  /** Epoch milliseconds when a running countdown ends. */
  endAt?: number;
  /** Elapsed milliseconds for a running stopwatch. */
  elapsedMs?: number;
}

function clockText(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

/**
 * What the timer notification should show. A running Pomodoro counts down to
 * its end time, the Flowtime stopwatch counts up, and a paused timer shows a
 * fixed time. Returns null when no timer is active.
 */
export function buildTimerNotification(
  timer: Pick<TimerState, 'mode' | 'running' | 'endAt' | 'remaining' | 'elapsed' | 'runStartedAt'>,
  durations: TimerDurations,
  taskTitle: string | null = null,
  now = Date.now(),
): TimerNotificationInfo | null {
  if (timer.mode === 'stopwatch') {
    const live = timer.running && timer.runStartedAt ? Math.max(0, (now - timer.runStartedAt) / 1000) : 0;
    const seconds = timer.elapsed + live;
    if (!timer.running && timer.elapsed <= 0) return null;
    if (timer.running) {
      return {
        title: 'Flowtime stopwatch',
        text: 'Running · tap to open Tempo',
        running: true,
        countdown: false,
        elapsedMs: Math.round(seconds * 1000),
      };
    }
    return { title: 'Flowtime stopwatch', text: `Paused · ${clockText(seconds)}`, running: false, countdown: false };
  }

  const names: Record<string, string> = { focus: 'Focus timer', short: 'Short break', long: 'Long break' };
  const title = names[timer.mode] ?? 'Focus timer';
  if (timer.running && timer.endAt) {
    if (timer.endAt <= now) return null;
    return {
      title,
      text: taskTitle ? taskTitle : 'Tap to open Tempo',
      running: true,
      countdown: true,
      endAt: timer.endAt,
    };
  }
  const total = (durations[timer.mode] ?? durations.focus) * 60;
  if (timer.remaining > 0 && timer.remaining < total) {
    return { title, text: `Paused · ${clockText(timer.remaining)} left`, running: false, countdown: false };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Android notifications and alarms
// ---------------------------------------------------------------------------

export const CHANNEL_REMINDERS = 'tempo-reminders';
export const CHANNEL_ALARMS = 'tempo-alarms';

export const soundRaw = (sound: unknown): string => `sound_${normalizeSound(sound)}`;

/** One Android notification channel for each reminder sound, so the phone plays the chosen sound even when Tempo is closed. */
export const reminderChannelId = (sound: unknown): string => `tempo-reminders-${normalizeSound(sound)}`;
/** One Android notification channel for each timer end sound. */
export const alarmChannelId = (sound: unknown): string => `tempo-alarms-${normalizeSound(sound, DEFAULT_TIMER_SOUND)}`;
const ACTION_TYPE = 'tempo-task';
const SMALL_ICON = 'ic_stat_tempo';

const DAILY_ID = 900001;
const FOCUS_ID = 900002;
const TEST_ID = 900003;
const CONFIRM_ID = 900004;
const SNOOZE_BASE = 960000;
const MAX_SCHEDULED = 200;

export type NotifPermission = 'granted' | 'denied' | 'default' | 'unsupported';

let initPromise: Promise<void> | null = null;

export function initAndroidNotifications(): Promise<void> {
  if (!isNative()) return Promise.resolve();
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await LocalNotifications.createChannel({
          id: CHANNEL_REMINDERS,
          name: 'Task reminders',
          description: 'Task due dates, daily planning nudges and reminders',
          importance: 5,
          visibility: 1,
          lights: true,
          lightColor: '#4F6EF7',
          vibration: true,
        });
        await LocalNotifications.createChannel({
          id: CHANNEL_ALARMS,
          name: 'Focus timer alarms',
          description: 'Alerts when a focus session or break ends',
          importance: 5,
          visibility: 1,
          lights: true,
          lightColor: '#4F6EF7',
          vibration: true,
        });
        // Per-sound channels. The channel sound is fixed by Android, so each
        // preset gets its own channel and every notification picks its channel.
        for (const option of SOUND_OPTIONS) {
          await LocalNotifications.createChannel({
            id: reminderChannelId(option.id),
            name: `Reminders · ${option.label}`,
            description: `Task reminders with the ${option.label.toLowerCase()} sound`,
            importance: 5,
            visibility: 1,
            lights: true,
            lightColor: '#4F6EF7',
            vibration: option.id !== 'silent',
            sound: soundRaw(option.id),
          });
          await LocalNotifications.createChannel({
            id: alarmChannelId(option.id),
            name: `Timer alarms · ${option.label}`,
            description: `Focus timer and break alerts with the ${option.label.toLowerCase()} sound`,
            importance: 5,
            visibility: 1,
            lights: true,
            lightColor: '#4F6EF7',
            vibration: option.id !== 'silent',
            sound: soundRaw(option.id),
          });
        }
        await LocalNotifications.registerActionTypes({
          types: [
            {
              id: ACTION_TYPE,
              actions: [
                { id: 'done', title: 'Done' },
                { id: 'snooze', title: 'Snooze 10 min' },
                { id: 'later', title: 'Remind me later' },
              ],
            },
          ],
        });
      } catch {
        initPromise = null;
      }
    })();
  }
  return initPromise;
}

export async function getNotificationPermission(): Promise<NotifPermission> {
  if (isNative()) {
    try {
      const result = await LocalNotifications.checkPermissions();
      if (result.display === 'granted') return 'granted';
      if (result.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'default';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotifPermission> {
  if (isNative()) {
    await initAndroidNotifications();
    try {
      const result = await LocalNotifications.requestPermissions();
      if (result.display === 'granted') return 'granted';
      if (result.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'denied';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'default';
  }
}

export async function getExactAlarmStatus(): Promise<{ supported: boolean; granted: boolean }> {
  if (!isNative()) return { supported: false, granted: false };
  try {
    const status = await LocalNotifications.checkExactNotificationSetting();
    return { supported: true, granted: status.exact_alarm === 'granted' };
  } catch {
    return { supported: false, granted: false };
  }
}

export async function openExactAlarmSettings(): Promise<void> {
  if (!isNative()) return;
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch {
    // The user can still turn it on in the phone settings.
  }
}

/** Ask the app shell to rebuild the widget snapshot and native schedule. */
export function requestAndroidResync(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('tempo-android-resync'));
}

function fnvHash(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 100000 + ((hash >>> 0) % 700000);
}

interface PlannedNotification {
  id: number;
  title: string;
  body: string;
  schedule: LocalNotificationSchema['schedule'];
  extra?: Record<string, unknown>;
  actionTypeId?: string;
  channelId: string;
  /** Raw resource name, used on Android 7 and older where channels do not exist. */
  sound?: string;
}

/**
 * All task reminders, the daily planning nudge, and the focus alarm that should
 * be waiting in Android's alarm manager. Only future triggers are included.
 */
export function buildAndroidNotifications(data: AppData, timer: TimerState, now = new Date()): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  const used = new Set<number>();
  const nowMs = now.getTime();

  const add = (item: PlannedNotification) => {
    if (out.length >= MAX_SCHEDULED) return;
    let id = item.id;
    let guard = 0;
    while (used.has(id) && guard < 1000) {
      id = id >= 899999 ? 100000 : id + 1;
      guard += 1;
    }
    if (used.has(id)) return;
    used.add(id);
    out.push({ ...item, id });
  };

  const { settings, tasks } = data;
  const listSounds = new Map(data.lists.map((l) => [l.id, l.reminderSound]));
  const globalSound = normalizeSound(settings.reminderSound);
  const dated = tasks
    .filter((t) => !t.completed && !t.wontDo && !!t.dueDate && t.reminders.length > 0)
    .sort((a, b) => (dateTime(a.dueDate!, a.dueTime ?? '09:00')?.getTime() ?? 0) - (dateTime(b.dueDate!, b.dueTime ?? '09:00')?.getTime() ?? 0));

  // Reserve slots for the daily nudge and the focus alarm before task reminders fill the cap.
  if (settings.dailyReminderOn && settings.dailyReminder) {
    const [h, m] = settings.dailyReminder.split(':').map(Number);
    add({
      id: DAILY_ID,
      title: 'Daily planning',
      body: 'A gentle nudge to look at what matters today.',
      schedule: { on: { hour: Number.isFinite(h) ? h : 9, minute: Number.isFinite(m) ? m : 0 }, allowWhileIdle: true },
      extra: { daily: true },
      channelId: reminderChannelId(globalSound),
      sound: soundRaw(globalSound),
    });
  }

  if (timer.running && timer.endAt && timer.mode !== 'stopwatch' && timer.endAt > nowMs + 1000) {
    const isFocus = timer.mode === 'focus';
    add({
      id: FOCUS_ID,
      title: isFocus ? 'Focus session complete' : 'Break is over',
      body: isFocus ? 'Time to breathe. Your focus session is saved on your timeline.' : 'Ready when you are. Pick one small thing and begin.',
      schedule: { at: new Date(timer.endAt), allowWhileIdle: true },
      extra: { focus: true },
      channelId: alarmChannelId(settings.timerSound),
      sound: soundRaw(normalizeSound(settings.timerSound, DEFAULT_TIMER_SOUND)),
    });
  }

  for (const task of dated) {
    const due = dateTime(task.dueDate!, task.dueTime ?? '09:00');
    if (!due) continue;
    const sound = resolveReminderSound(listSounds.get(task.listId), globalSound);
    const channelId = reminderChannelId(sound);
    const rawSound = soundRaw(sound);
    for (const offset of task.reminders) {
      const trigger = due.getTime() - offset * 60_000;
      const body = offset === 0 ? 'It is time.' : `Starts in ${offset} min.`;
      if (task.constantReminder) {
        // Android's repeating alarms are inexact, so queue exact one-minute copies.
        for (let k = 0; k < 10; k += 1) {
          const at = trigger + k * 60_000;
          if (at <= nowMs + 1000) continue;
          add({
            id: fnvHash(`task:${task.id}:${offset}:${k}`),
            title: task.title,
            body: k === 0 ? body : 'Still on your list.',
            schedule: { at: new Date(at), allowWhileIdle: true },
            extra: { taskId: task.id, offset, constant: true },
            actionTypeId: ACTION_TYPE,
            channelId,
            sound: rawSound,
          });
        }
      } else if (trigger > nowMs + 1000) {
        add({
          id: fnvHash(`task:${task.id}:${offset}`),
          title: task.title,
          body,
          schedule: { at: new Date(trigger), allowWhileIdle: true },
          extra: { taskId: task.id, offset },
          actionTypeId: ACTION_TYPE,
          channelId,
          sound: rawSound,
        });
      }
    }
  }

  return out.sort((a, b) => {
    const ta = a.schedule?.at ? new Date(a.schedule.at).getTime() : Number.MAX_SAFE_INTEGER;
    const tb = b.schedule?.at ? new Date(b.schedule.at).getTime() : Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });
}

let syncQueue: Promise<void> = Promise.resolve();

type TimerSyncState = Pick<
  TimerState,
  'mode' | 'running' | 'endAt' | 'remaining' | 'elapsed' | 'runStartedAt' | 'taskId'
>;

export function scheduleAndroidSync(data: AppData, timer: TimerState): Promise<void> {
  if (!isNative()) return Promise.resolve();
  const dataCopy = data;
  const timerCopy: TimerSyncState = {
    mode: timer.mode,
    running: timer.running,
    endAt: timer.endAt,
    remaining: timer.remaining,
    elapsed: timer.elapsed,
    runStartedAt: timer.runStartedAt,
    taskId: timer.taskId,
  };
  syncQueue = syncQueue.catch(() => undefined).then(() => applyAndroidSync(dataCopy, timerCopy));
  return syncQueue;
}

async function applyAndroidSync(data: AppData, timer: TimerSyncState): Promise<void> {
  await initAndroidNotifications();

  // Show or hide the live timer in the notification bar.
  try {
    if (Capacitor.isPluginAvailable('TempoTimer')) {
      const taskTitle = timer.taskId ? data.tasks.find((t) => t.id === timer.taskId)?.title ?? null : null;
      const info = buildTimerNotification(
        timer,
        { focus: data.settings.focusMinutes, short: data.settings.shortBreak, long: data.settings.longBreak },
        taskTitle,
      );
      if (info) {
        await TempoTimer.show({
          title: info.title,
          text: info.text,
          running: info.running,
          countdown: info.countdown,
          endAt: info.endAt ?? 0,
          elapsedMs: info.elapsedMs ?? 0,
          taskId: timer.taskId ?? '',
        });
      } else {
        await TempoTimer.hide();
      }
    }
  } catch {
    // The timer notification is optional; scheduled alarms still work.
  }

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
  } catch {
    return;
  }

  let pendingIds: number[] = [];
  try {
    const pending = await LocalNotifications.getPending();
    pendingIds = pending.notifications.filter((n) => n.id < SNOOZE_BASE).map((n) => n.id);
  } catch {
    // If pending alarms cannot be read, old ones are left in place and new ones still get added.
  }

  const planned = buildAndroidNotifications(data, timer as TimerState).slice(0, MAX_SCHEDULED);
  // Add the new alarms first. Only cancel old alarms after the new set is in place,
  // so a failure or a closed app can never leave Tempo with no alarms at all.
  if (planned.length > 0) {
    try {
      await LocalNotifications.schedule({
        notifications: planned.map((p) => ({
          id: p.id,
          title: p.title,
          body: p.body,
          schedule: p.schedule,
          extra: p.extra,
          actionTypeId: p.actionTypeId,
          channelId: p.channelId,
          sound: p.sound,
          smallIcon: SMALL_ICON,
        })),
      });
    } catch {
      // Keep the old alarms; the next app resume retries.
      return;
    }
  }

  const plannedIds = new Set(planned.map((p) => p.id));
  const stale = pendingIds.filter((id) => !plannedIds.has(id)).map((id) => ({ id }));
  if (stale.length > 0) {
    try {
      await LocalNotifications.cancel({ notifications: stale });
    } catch {
      // Stale alarms may fire once more. They are removed on the next sync.
    }
  }
}

export async function sendAndroidTestNotification(title: string, body: string, id = TEST_ID): Promise<boolean> {
  if (!isNative()) return false;
  await initAndroidNotifications();
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return false;
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body,
          schedule: { at: new Date(Date.now() + 1200), allowWhileIdle: true },
          channelId: CHANNEL_REMINDERS,
          smallIcon: SMALL_ICON,
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

/** Show a notification right away (used for location reminders while the app is open). */
export async function sendAndroidNotificationNow(title: string, body: string, key: string, extra?: Record<string, unknown>): Promise<boolean> {
  if (!isNative()) return false;
  await initAndroidNotifications();
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return false;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: fnvHash(`now:${key}`),
          title,
          body,
          schedule: { at: new Date(Date.now() + 500) },
          extra,
          channelId: CHANNEL_REMINDERS,
          smallIcon: SMALL_ICON,
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

export async function snoozeTaskReminder(taskId: string, delayMinutes = 10, taskTitle = '', channelId = CHANNEL_REMINDERS, sound?: string): Promise<void> {
  if (!isNative()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    const id = SNOOZE_BASE + (fnvHash(`snooze:${taskId}:${Date.now()}`) % 20000);
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title: taskTitle ? `Snoozed: ${taskTitle}` : 'Snoozed reminder',
          body: 'It is time. Tap to mark it done or snooze again.',
          schedule: { at: new Date(Date.now() + delayMinutes * 60_000), allowWhileIdle: true },
          extra: { taskId, snoozed: true },
          actionTypeId: ACTION_TYPE,
          channelId,
          sound,
          smallIcon: SMALL_ICON,
        },
      ],
    });
  } catch {
    // ignore
  }
}

export function onAndroidNotificationAction(
  handler: (actionId: string, extra: Record<string, unknown>) => void,
): Promise<PluginListenerHandle> | null {
  if (!isNative()) return null;
  return LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    const extra = (event.notification?.extra ?? {}) as Record<string, unknown>;
    handler(event.actionId ?? '', extra);
  });
}

/** Used when the user taps "Mark done" on a reminder notification. */
export async function sendAndroidConfirmation(): Promise<void> {
  await sendAndroidTestNotification('Tempo reminders are on', 'We will nudge you when a task is due.', CONFIRM_ID);
}
