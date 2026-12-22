import { useEffect, useRef } from 'react';
import type { AppData } from '../types';
import { isNative, sendAndroidNotificationNow } from './android';
import { dateKey, dateTime } from './date';
import { playSound, resolveReminderSound } from './sounds';

const FIRED_KEY = 'tempo.reminders.fired';
/** Window event that opens the in-app reminder popup. */
export const REMINDER_POPUP_EVENT = 'tempo-reminder-popup';

const loadFired = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(FIRED_KEY) || '{}') as Record<string, number>;
  } catch {
    return {};
  }
};

const saveFired = (fired: Record<string, number>) => {
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
  } catch {
    // ignore storage errors
  }
};

export interface MissedReminder {
  taskId: string;
  title: string;
  offset: number;
  trigger: number;
  dueDate: string;
  dueTime?: string;
  body: string;
}

/**
 * Reminders whose time passed in the last 7 days while Tempo was closed and
 * that never fired. They are shown in the Welcome back popup so they are not lost.
 */
export function findMissedReminders(data: AppData, now = new Date()): MissedReminder[] {
  const fired = loadFired();
  const nowMs = now.getTime();
  const maxAge = 7 * 24 * 3600_000;
  const out: MissedReminder[] = [];
  for (const task of data.tasks) {
    if (task.completed || task.wontDo || !task.dueDate || task.reminders.length === 0) continue;
    const due = dateTime(task.dueDate, task.dueTime ?? '09:00');
    if (!due) continue;
    for (const offset of task.reminders) {
      const trigger = due.getTime() - offset * 60_000;
      if (trigger > nowMs) continue;
      if (nowMs - trigger > maxAge) continue;
      if (fired[`task:${task.id}:${offset}`]) continue;
      out.push({
        taskId: task.id,
        title: task.title,
        offset,
        trigger,
        dueDate: task.dueDate,
        dueTime: task.dueTime,
        body: offset === 0 ? 'It is time.' : `Starts in ${offset} min.`,
      });
    }
  }
  return out.sort((a, b) => a.trigger - b.trigger);
}

/** Mark these reminders as handled so they do not show again on the next open. */
export function acknowledgeMissedReminders(list: MissedReminder[], now = Date.now()): void {
  if (list.length === 0) return;
  const fired = loadFired();
  for (const item of list) fired[`task:${item.taskId}:${item.offset}`] = now;
  saveFired(fired);
}


export function sendBrowserNotification(title: string, body: string, tag?: string): boolean {
  if (isNative()) return false;
  if (!('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    const notice = new Notification(title, {
      body,
      tag,
      icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='18' fill='%234f6ef7'/%3E%3Cpath d='M18 34l9 9 19-22' fill='none' stroke='white' stroke-width='7' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E",
    });
    notice.onclick = () => {
      window.focus();
      notice.close();
    };
    return true;
  } catch {
    return false;
  }
}

const distanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

/**
 * Fires gentle in-app and browser reminders while Tempo is open.
 * Reminders do not repeat forever unless the task has "keep reminding" turned on.
 */
export function useReminders(data: AppData, notify: (message: string, tone?: 'default' | 'success' | 'warning') => void) {
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    let lastGeoCheck = 0;
    let geoBusy = false;

    const fire = (title: string, body: string, tag: string, listId?: string, taskId?: string, location?: { label: string; lat: number; lng: number } | null) => {
      notify(`${title} — ${body}`);
      if (taskId) {
        // The app is open, so ask right away what to do next.
        window.dispatchEvent(
          new CustomEvent(REMINDER_POPUP_EVENT, { detail: { taskId, title, body, location: location ?? null } }),
        );
      }
      if (isNative()) {
        // Task reminders, the daily nudge and the focus alarm are scheduled natively.
        // Location reminders have no native scheduler, so show them right away.
        if (tag.startsWith('location:')) void sendAndroidNotificationNow(title, body, tag, { location: true });
      } else {
        sendBrowserNotification(title, body, tag);
      }
      const { settings, lists } = dataRef.current;
      if (settings.notificationSound) {
        const list = listId ? lists.find((l) => l.id === listId) : undefined;
        playSound(resolveReminderSound(list?.reminderSound, settings.reminderSound));
      }
    };

    const check = () => {
      const { settings, tasks } = dataRef.current;
      const now = new Date();
      const nowMs = now.getTime();
      const today = dateKey(now);
      const fired = loadFired();
      let dirty = false;

      for (const task of tasks) {
        if (task.completed || !task.dueDate) continue;
        const due = dateTime(task.dueDate, task.dueTime ?? '09:00');
        if (!due) continue;

        for (const offset of task.reminders) {
          const trigger = due.getTime() - offset * 60_000;
          if (nowMs < trigger) continue;
          const key = `task:${task.id}:${offset}`;
          const last = fired[key];

          if (task.constantReminder) {
            if (!last || nowMs - last >= 60_000) {
              const late = nowMs - trigger > 7 * 24 * 3600_000;
              if (late) continue;
              fire(task.title, offset === 0 ? 'It is time.' : `Starts in ${offset} min.`, key, task.listId, task.id, task.location ?? null);
              fired[key] = nowMs;
              dirty = true;
            }
          } else if (!last && nowMs - trigger <= 90_000) {
            fire(task.title, offset === 0 ? 'It is time.' : `Starts in ${offset} min.`, key, task.listId, task.id, task.location ?? null);
            fired[key] = nowMs;
            dirty = true;
          }
        }
      }

      // Daily planning nudge
      if (settings.dailyReminderOn && settings.dailyReminder) {
        const [h, m] = settings.dailyReminder.split(':').map(Number);
        const trigger = new Date(now);
        trigger.setHours(h || 0, m || 0, 0, 0);
        const key = `daily:${today}`;
        if (!fired[key] && nowMs >= trigger.getTime() && nowMs - trigger.getTime() <= 90_000) {
          const active = tasks.filter((t) => !t.completed && t.dueDate && t.dueDate <= today).length;
          fire('Daily planning', active > 0 ? `${active} task${active === 1 ? '' : 's'} on your radar today.` : 'A fresh day. What matters most?', key);
          fired[key] = nowMs;
          dirty = true;
        }
      }

      // LocalStorage cleanup so the record does not grow forever
      const cutoff = nowMs - 32 * 24 * 3600_000;
      for (const key of Object.keys(fired)) {
        if (key.startsWith('task:') && fired[key] < cutoff) {
          delete fired[key];
          dirty = true;
        }
      }
      if (dirty) saveFired(fired);

      // Location reminders (optional, checks permission quietly)
      const located = tasks.filter((t) => !t.completed && t.location);
      if (located.length > 0 && !geoBusy && nowMs - lastGeoCheck > 60_000 && navigator.permissions && navigator.geolocation) {
        lastGeoCheck = nowMs;
        geoBusy = true;
        navigator.permissions
          .query({ name: 'geolocation' as PermissionName })
          .then((status) => {
            if (status.state !== 'granted')return;
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                geoBusy = false;
                const fresh = loadFired();
                let changed = false;
                located.forEach((task) => {
                  if (!task.location) return;
                  const km = distanceKm(pos.coords.latitude, pos.coords.longitude, task.location.lat, task.location.lng);
                  const key = `location:${task.id}`;
                  if (km <= 0.3 && (!fresh[key] || Date.now() - fresh[key] > 6 * 3600_000)) {
                    fire(task.title, `You are near ${task.location.label}.`, key, task.listId, task.id, task.location);
                    fresh[key] = Date.now();
                    changed = true;
                  }
                });
                if (changed) saveFired(fresh);
              },
              () => {
                geoBusy = false;
              },
              { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 },
            );
          })
          .catch(() => {
            geoBusy = false;
          });
      }
    };

    check();
    const timer = window.setInterval(check, 15_000);
    return () => window.clearInterval(timer);
  }, [notify]);
}
