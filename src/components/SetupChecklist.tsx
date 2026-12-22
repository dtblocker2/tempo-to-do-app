import { useEffect, useState } from 'react';
import { BatteryCharging, BellRing, Clock, X } from 'lucide-react';
import {
  getBatteryExempt,
  getExactAlarmStatus,
  getNotificationPermission,
  isNative,
  openBatterySettings,
  openExactAlarmSettings,
  requestAndroidResync,
  requestNotificationPermission,
  sendAndroidConfirmation,
  type NotifPermission,
} from '../lib/android';

const DISMISS_KEY = 'tempo.setup.dismissed';

/**
 * First-run checklist for Android. It shows only the steps that are still
 * missing: notifications, exact alarms and background use. Each step opens the
 * right phone screen. The list hides itself when every step is done.
 */
export function SetupChecklist() {
  const native = isNative();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [permission, setPermission] = useState<NotifPermission>(native ? 'default' : 'unsupported');
  const [exact, setExact] = useState({ supported: false, granted: false });
  const [batteryExempt, setBatteryExempt] = useState(true);

  useEffect(() => {
    if (!native || hidden) return;
    let alive = true;
    const refresh = async () => {
      const [perm, exactStatus, exempt] = await Promise.all([
        getNotificationPermission(),
        getExactAlarmStatus(),
        getBatteryExempt(),
      ]);
      if (!alive) return;
      setPermission(perm);
      setExact(exactStatus);
      setBatteryExempt(exempt);
    };
    void refresh();
    window.addEventListener('focus', refresh);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [native, hidden]);

  if (!native || hidden) return null;

  const items: { key: string; icon: typeof BellRing; title: string; text: string; action: string; run: () => void | Promise<void> }[] = [];
  if (permission !== 'granted') {
    items.push({
      key: 'notif',
      icon: BellRing,
      title: 'Turn on notifications',
      text: 'Tempo needs notifications to remind you about tasks.',
      action: 'Enable',
      run: async () => {
        const result = await requestNotificationPermission();
        setPermission(result);
        if (result === 'granted') {
          await sendAndroidConfirmation();
          requestAndroidResync();
        }
      },
    });
  }
  if (permission === 'granted' && exact.supported && !exact.granted) {
    items.push({
      key: 'exact',
      icon: Clock,
      title: 'Allow exact alarms',
      text: 'So a reminder rings at the right minute, not late.',
      action: 'Allow',
      run: async () => {
        await openExactAlarmSettings();
      },
    });
  }
  if (permission === 'granted' && !batteryExempt) {
    items.push({
      key: 'battery',
      icon: BatteryCharging,
      title: 'Let Tempo run in the background',
      text: 'Battery saving can hold reminders until you pick up your phone.',
      action: 'Allow',
      run: async () => {
        await openBatterySettings();
      },
    });
  }
  if (items.length === 0) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setHidden(true);
  };

  return (
    <div className="settings-callout setup-checklist" role="status">
      <div className="setup-head">
        <div>
          <strong>Finish setting up Tempo</strong>
          <span>{items.length} {items.length === 1 ? 'step' : 'steps'} left so reminders arrive on time.</span>
        </div>
        <button className="icon-btn" onClick={dismiss} aria-label="Hide setup list" title="Hide"><X size={15} /></button>
      </div>
      <ul className="setup-list">
        {items.map((item) => (
          <li key={item.key}>
            <item.icon size={16} />
            <div>
              <strong>{item.title}</strong>
              <span>{item.text}</span>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => void item.run()}>{item.action}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
