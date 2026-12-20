import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  ChevronRight,
  DatabaseBackup,
  Download,
  FileUp,
  Keyboard,
  Layers,
  Lock,
  Monitor,
  Moon,
  Palette,
  Play,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Smartphone,
  Sun,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import type { SettingsTab, TimelineLayers } from '../types';
import {
  getExactAlarmStatus,
  getNotificationPermission,
  initAndroidNotifications,
  isNative,
  openExactAlarmSettings,
  requestAndroidResync,
  requestNotificationPermission,
  sendAndroidConfirmation,
  sendAndroidTestNotification,
  type NotifPermission,
} from '../lib/android';
import { hasPin, lockNow, markUnlocked, removePin, setPin, verifyPin } from '../lib/lock';
import { sendBrowserNotification } from '../lib/reminders';
import { timeAgo } from '../lib/date';
import { playSound, SOUND_OPTIONS } from '../lib/sounds';
import { buildBackup, deleteBackup, formatBackupSize, listBackups, parseBackup, saveLocalBackup, type LocalBackup } from '../lib/backup';
import { useStore } from '../lib/store';
import { ACCENTS, downloadFile, getAccent } from '../lib/theme';
import { getWidgetDye, MINECRAFT_DYES, WIDGET_THEMES } from '../lib/widgets';
import { buildIcs, REPEAT_LABEL } from '../lib/tasks';
import { useUi } from '../lib/ui';
import { Modal } from './Modal';

const TABS: { id: SettingsTab; label: string; icon: typeof Palette }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'widgets', label: 'Widgets', icon: Smartphone },
  { id: 'timeline', label: 'Timeline & views', icon: Layers },
  { id: 'notifications', label: 'Reminders', icon: Bell },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'security', label: 'PIN lock', icon: Lock },
  { id: 'data', label: 'Data & backup', icon: DatabaseBackup },
];

const SETTINGS_KEYWORDS: Record<SettingsTab, string> = {
  appearance: 'theme dark light accent colour color density compact week time zone',
  widgets: 'home screen widget theme dye colours',
  timeline: 'active hours start end collapse timeline layers calendar task details seconds',
  notifications: 'reminder sound timer end seconds daily planning notifications',
  integrations: 'calendar feeds ics import sync',
  security: 'pin lock password private',
  data: 'backup restore export import reset clear storage',
  shortcuts: 'keyboard keys',
};

const TIMELINE_LAYERS: { key: keyof TimelineLayers; label: string }[] = [
  { key: 'tasks', label: 'Tasks' },
  { key: 'focus', label: 'Pomodoro and stopwatch records' },
  { key: 'events', label: 'Calendar events' },
  { key: 'habits', label: 'Habits' },
  { key: 'countdowns', label: 'Countdown days' },
];

const FALLBACK_ZONES = [
  'UTC', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Lisbon', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Sao_Paulo', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland',
];

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <label className="switch-wrap">
      <input type="checkbox" className="switch-input" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="switch-ui" />
    </label>
  );
}

export function SettingsModal({ initialTab }: { initialTab?: SettingsTab }) {
  const {
    data,
    updateSettings,
    importData,
    resetData,
    clearData,
    notify,
    addCalendarFeed,
    updateCalendarFeed,
    deleteCalendarFeed,
    syncCalendarFeed,
    syncAllCalendarFeeds,
  } = useStore();
  const { closeModal, openModal } = useUi();
  const settings = data.settings;
  const [tab, setTab] = useState<SettingsTab>(initialTab && initialTab !== 'shortcuts' ? initialTab : 'appearance');
  const [settingsQuery, setSettingsQuery] = useState('');
  const native = isNative();
  const [permission, setPermission] = useState<NotifPermission>(() =>
    native ? 'default' : typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const [exactAlarm, setExactAlarm] = useState<{ supported: boolean; granted: boolean }>({ supported: false, granted: false });
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const [pinOn, setPinOn] = useState(() => hasPin());
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinNew, setPinNew] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [feedUrl, setFeedUrl] = useState('');
  const [feedName, setFeedName] = useState('');
  const [feedList, setFeedList] = useState('');
  const [feedBusy, setFeedBusy] = useState<string | null>(null);
  const [backups, setBackups] = useState<LocalBackup[]>(() => listBackups());

  useEffect(() => {
    if (tab === 'data') setBackups(listBackups());
  }, [tab, data]);
  const selectedFeedList = data.lists.some((l) => l.id === feedList) ? feedList : data.lists[0]?.id ?? 'inbox';

  const timezones = useMemo(() => {
    let zones: string[] = [];
    try {
      const fn = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
      if (fn) zones = fn('timeZone');
    } catch {
      zones = [];
    }
    if (zones.length === 0) zones = FALLBACK_ZONES;
    if (!zones.includes(settings.timezone)) zones = [settings.timezone, ...zones];
    return zones;
  }, [settings.timezone]);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const value = await getNotificationPermission();
      if (alive) setPermission(value);
      if (native) {
        const exact = await getExactAlarmStatus();
        if (alive) setExactAlarm(exact);
      }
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
  }, [native]);

  const requestNotifications = async () => {
    if (native) {
      try {
        const result = await requestNotificationPermission();
        setPermission(result);
        if (result === 'granted') {
          await initAndroidNotifications();
          notify('Android notifications are on.', 'success');
          await sendAndroidConfirmation();
          requestAndroidResync();
          setExactAlarm(await getExactAlarmStatus());
        } else if (result === 'denied') {
          notify('Notifications are blocked in your phone’s app settings.', 'warning');
        } else {
          notify('Notifications were not enabled.');
        }
      } catch {
        notify('Could not request notification permission here.');
      }
      return;
    }
    if (typeof Notification === 'undefined') {
      notify('This browser does not support desktop notifications.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        notify('Desktop notifications are on.', 'success');
        sendBrowserNotification('Tempo reminders are on', 'We will nudge you when a task is due.');
      } else if (result === 'denied') {
        notify('Notifications are blocked in your browser settings.', 'warning');
      } else {
        notify('Notifications were not enabled.');
      }
    } catch {
      notify('Could not request notification permission here.');
    }
  };

  const testReminder = async () => {
    if (native) {
      const sent = await sendAndroidTestNotification('Tempo test reminder', 'This is how a due-task reminder will look.');
      notify(sent ? 'Test notification sent — check your notification shade.' : 'Android notifications are off, so this is your in-app reminder.', sent ? 'success' : 'default');
      return;
    }
    const sent = sendBrowserNotification('Tempo test reminder', 'This is how a due-task reminder will look.');
    notify(sent ? 'Test notification sent — check your desktop.' : 'Browser notifications are off, so this is your in-app reminder.', sent ? 'success' : 'default');
  };

  const allowExactAlarms = async () => {
    await openExactAlarmSettings();
    window.setTimeout(() => {
      void getExactAlarmStatus().then(setExactAlarm);
    }, 800);
    notify('Turn on “Alarms & reminders” for Tempo, then come back.');
  };

  const addFeed = async () => {
    if (!feedUrl.trim()) {
      notify('Paste a calendar link first.', 'warning');
      return;
    }
    const feed = addCalendarFeed({ name: feedName, url: feedUrl, listId: selectedFeedList });
    setFeedUrl('');
    setFeedName('');
    setFeedBusy(feed.id);
    await syncCalendarFeed(feed.id);
    setFeedBusy(null);
  };

  const syncOneFeed = async (id: string) => {
    if (feedBusy) return;
    setFeedBusy(id);
    await syncCalendarFeed(id);
    setFeedBusy(null);
  };

  const syncEveryFeed = async () => {
    if (feedBusy) return;
    setFeedBusy('all');
    await syncAllCalendarFeeds();
    setFeedBusy(null);
  };

  const refreshBackups = () => setBackups(listBackups());

  const exportBackup = () => {
    saveLocalBackup(data);
    refreshBackups();
    downloadFile(`tempo-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(buildBackup(data), null, 2));
    notify(native ? 'Backup ready — save it to a cloud drive or share it.' : 'Backup downloaded', 'success');
  };

  const createLocalBackup = () => {
    const saved = saveLocalBackup(data);
    refreshBackups();
    if (saved) notify('Backup saved on this device', 'success');
    else notify('Could not save a backup. Device storage may be full.', 'warning');
  };

  const restoreLocal = (backup: LocalBackup) => {
    if (!window.confirm(`Restore the backup from ${new Date(backup.at).toLocaleString()}? Your current data will be replaced.`)) return;
    saveLocalBackup(data);
    const ok = importData(backup.data);
    refreshBackups();
    if (ok) notify('Backup restored', 'success');
    else notify('Could not restore that backup.', 'warning');
  };

  const onImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const restored = parseBackup(parsed);
        if (!restored) {
          notify('That file does not look like a Tempo backup.', 'warning');
          return;
        }
        saveLocalBackup(data);
        const ok = importData(restored);
        refreshBackups();
        if (!ok) notify('That file does not look like a Tempo backup.', 'warning');
      } catch {
        notify('Could not read that backup file. Is it valid JSON?', 'warning');
      }
    };
    reader.readAsText(file);
    if (importRef.current) importRef.current.value = '';
  };

  const exportCalendar = () => {
    const names = Object.fromEntries(data.lists.map((l) => [l.id, l.name]));
    downloadFile('tempo-calendar.ics', buildIcs(data.tasks, names), 'text/calendar;charset=utf-8');
    notify(
      native
        ? 'Calendar file ready — choose where to save or share it.'
        : 'Calendar file downloaded. Import it into Google Calendar, Apple Calendar, or Outlook.',
      'success',
    );
  };

  const doReset = () => {
    resetData();
    setConfirmReset(false);
    closeModal();
  };

  const doClear = () => {
    clearData();
    setConfirmClear(false);
    closeModal();
  };

  const savePin = async () => {
    setPinError('');
    setPinMsg('');
    if (pinOn) {
      const ok = await verifyPin(pinCurrent.trim());
      if (!ok) {
        setPinError('The current PIN is not correct.');
        return;
      }
    }
    const next = pinNew.trim();
    if (!/^\d{4,8}$/.test(next)) {
      setPinError('Use 4 to 8 digits for the PIN.');
      return;
    }
    if (next !== pinConfirm.trim()) {
      setPinError('The two PIN entries do not match.');
      return;
    }
    await setPin(next);
    markUnlocked();
    setPinOn(true);
    setPinCurrent('');
    setPinNew('');
    setPinConfirm('');
    setPinMsg(pinOn ? 'PIN changed.' : 'PIN lock is on. It will be asked the next time Tempo opens.');
    notify('PIN lock saved', 'success');
  };

  const disablePin = async () => {
    setPinError('');
    setPinMsg('');
    if (!pinCurrent.trim()) {
      setPinError('Enter your current PIN first.');
      return;
    }
    const ok = await verifyPin(pinCurrent.trim());
    if (!ok) {
      setPinError('The current PIN is not correct.');
      return;
    }
    removePin();
    setPinOn(false);
    setPinCurrent('');
    setPinNew('');
    setPinConfirm('');
    setPinMsg('PIN lock is off.');
    notify('PIN lock removed');
  };

  return (
    <Modal
      title="Settings"
      onClose={closeModal}
      size="xl"
      className="settings-modal"
    >
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          <label className="settings-search">
            <Search size={14} />
            <input
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Search settings"
              aria-label="Search settings"
            />
          </label>
          {TABS.filter(({ id, label }) => {
            const q = settingsQuery.trim().toLowerCase();
            if (!q) return true;
            const words = `${label} ${SETTINGS_KEYWORDS[id] ?? ''}`.toLowerCase();
            return q.split(/\s+/).every((part) => words.includes(part));
          }).map(({ id, label, icon: Icon }) => (
            <button key={id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>
              <Icon size={16} /> <span>{label}</span> <ChevronRight size={14} className="settings-nav-arrow" />
            </button>
          ))}
          {settingsQuery.trim() && !TABS.some(({ id, label }) => `${label} ${SETTINGS_KEYWORDS[id] ?? ''}`.toLowerCase().includes(settingsQuery.trim().toLowerCase())) && (
            <p className="settings-search-empty">No settings section matches “{settingsQuery.trim()}”.</p>
          )}
          <div className="settings-nav-sep" />
          <button onClick={() => openModal({ type: 'shortcuts' })}>
            <Keyboard size={16} /> <span>Keyboard shortcuts</span> <ChevronRight size={14} className="settings-nav-arrow" />
          </button>
        </nav>

        <div className="settings-pane">
          {tab === 'appearance' && (
            <div className="settings-section">
              <div className="settings-section-head">
                <h3>Theme</h3>
              </div>
              <div className="theme-cards">
                {(['light', 'dark'] as const).map((theme) => {
                  const active = settings.theme === theme;
                  return (
                    <button key={theme} className={`theme-card ${active ? 'is-active' : ''}`} onClick={() => updateSettings({ theme })}>
                      <div className={`theme-mock theme-mock-${theme}`}>
                        <span className="tm-side">
                          <i /><i /><i />
                        </span>
                        <span className="tm-main">
                          <i className="tm-title" />
                          <i className="tm-card" />
                          <i className="tm-card tm-card-short" />
                          <i className="tm-btn" style={{ background: getAccent(settings.accent).value }} />
                        </span>
                      </div>
                      <div className="theme-card-label">
                        <span>{theme === 'light' ? <Sun size={15} /> : <Moon size={15} />}</span>
                        <div><strong>{theme === 'light' ? 'Light' : 'Dark'}</strong><em>{theme === 'light' ? 'Warm and airy' : 'Soft on the eyes'}</em></div>
                        {active && <span className="theme-check"><Check size={13} strokeWidth={3} /></span>}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="settings-subhead">
                <h3>Accent colour</h3>
              </div>
              <div className="accent-row">
                {ACCENTS.map((accent) => (
                  <button key={accent.id} className={`accent-pick ${settings.accent === accent.id ? 'is-active' : ''}`} onClick={() => updateSettings({ accent: accent.id })} title={accent.label}>
                    <span style={{ background: accent.value }}>{settings.accent === accent.id && <Check size={15} strokeWidth={3} />}</span>
                    <em>{accent.label}</em>
                  </button>
                ))}
              </div>

              <div className="settings-subhead">
                <h3>Workspace</h3>
              </div>
              <div className="settings-rows">
                <div className="settings-row">
                  <div><strong>Week starts on</strong></div>
                  <select className="field settings-select" value={settings.weekStartsOn} onChange={(e) => updateSettings({ weekStartsOn: Number(e.target.value) })}>
                    <option value={1}>Monday</option>
                    <option value={0}>Sunday</option>
                    <option value={6}>Saturday</option>
                  </select>
                </div>
                <div className="settings-row">
                  <div><strong>Time zone</strong></div>
                  <select className="field settings-select settings-select-wide" value={settings.timezone} onChange={(e) => updateSettings({ timezone: e.target.value })}>
                    {timezones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
                  </select>
                </div>
                <div className="settings-row">
                  <div><strong>Compact density</strong></div>
                  <Switch checked={settings.compact} onChange={(v) => updateSettings({ compact: v })} label="Compact density" />
                </div>
              </div>
            </div>
          )}

          {tab === 'widgets' && (
            <div className="settings-section">
              <div className="settings-section-head">
                <h3>Widget theme</h3>
              </div>
              <div className="widget-theme-row">
                {WIDGET_THEMES.map((themeOption) => {
                  const active = settings.widgetTheme === themeOption.id;
                  return (
                    <button key={themeOption.id} className={`widget-theme-card widget-theme-${themeOption.id} ${active ? 'is-active' : ''}`} onClick={() => updateSettings({ widgetTheme: themeOption.id })}>
                      <span className="widget-theme-preview" style={{ ['--dye' as string]: getWidgetDye(settings.widgetDye).accent }}>
                        <i className="wtp-bar" />
                        <i className="wtp-title" />
                        <i className="wtp-big" />
                        <i className="wtp-line" />
                      </span>
                      <span className="widget-theme-label">{themeOption.label}{active && <Check size={14} strokeWidth={3} />}</span>
                    </button>
                  );
                })}
              </div>
              <div className="settings-subhead">
                <h3>Minecraft dye</h3>
              </div>
              <div className="dye-grid">
                {MINECRAFT_DYES.map((dye) => {
                  const active = settings.widgetDye === dye.id;
                  const light = dye.id === 'white' || dye.id === 'yellow' || dye.id === 'lime' || dye.id === 'pink';
                  return (
                    <button key={dye.id} className={`dye-pick ${active ? 'is-active' : ''}`} onClick={() => updateSettings({ widgetDye: dye.id })} title={dye.label}>
                      <span style={{ background: dye.accent }}>{active && <Check size={14} strokeWidth={3} style={{ color: light ? '#111111' : '#ffffff' }} />}</span>
                      <em>{dye.label.replace(' dye', '')}</em>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'timeline' && (
            <div className="settings-section">
              <div className="settings-section-head">
                <h3>What shows on the timeline</h3>
              </div>
              <div className="settings-rows">
                {TIMELINE_LAYERS.map(({ key, label }) => (
                  <div className="settings-row" key={key}>
                    <div><strong>{label}</strong></div>
                    <Switch checked={settings.timeline[key]} onChange={(v) => updateSettings({ timeline: { ...settings.timeline, [key]: v } })} label={label} />
                  </div>
                ))}
              </div>

              <div className="settings-subhead">
                <h3>Task detail in day and agenda views</h3>
              </div>
              <div className="settings-rows">
                <div className="settings-row">
                  <div><strong>Show task description and subtasks</strong></div>
                  <Switch checked={settings.showTaskDetails} onChange={(v) => updateSettings({ showTaskDetails: v })} label="Show task description and subtasks" />
                </div>
                <div className="settings-row">
                  <div><strong>Hide completed tasks on the timeline</strong><em className="settings-row-hint">Completed tasks stay in your lists but drop off the calendar time grid.</em></div>
                  <Switch checked={!!settings.hideCompletedInTimeline} onChange={(v) => updateSettings({ hideCompletedInTimeline: v })} label="Hide completed tasks on the timeline" />
                </div>
              </div>

              <div className="settings-subhead">
                <h3>Active hours</h3>
              </div>
              <div className="settings-rows">
                <div className="settings-row">
                  <div><strong>Show only active hours</strong><em className="settings-row-hint">Hide early morning and late night hours on Day, 3 days and Week timelines.</em></div>
                  <Switch checked={!!settings.collapseInactive} onChange={(v) => updateSettings({ collapseInactive: v })} label="Show only active hours" />
                </div>
                <div className="settings-row">
                  <div><strong>Active time starts</strong></div>
                  <input type="time" className="field" value={settings.activeStart ?? '07:00'} onChange={(e) => updateSettings({ activeStart: e.target.value || '07:00' })} aria-label="Active time starts" />
                </div>
                <div className="settings-row">
                  <div><strong>Active time ends</strong></div>
                  <input type="time" className="field" value={settings.activeEnd ?? '23:00'} onChange={(e) => updateSettings({ activeEnd: e.target.value || '23:00' })} aria-label="Active time ends" />
                </div>
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="settings-section">
              <div className="settings-section-head">
                <h3>Reminders that reach you</h3>
              </div>
              <div className="settings-callout">
                <BellRing size={18} />
                <div>
                  <strong>{native ? 'Android notifications' : 'Browser notifications'}: {permission === 'granted' ? 'On' : permission === 'denied' ? 'Blocked' : permission === 'unsupported' ? 'Not supported' : 'Not enabled yet'}</strong>
                  <span>{permission === 'granted' ? 'On' : permission === 'denied' ? 'Blocked' : permission === 'unsupported' ? 'Not supported' : 'Off'}</span>
                </div>
                <div className="callout-actions">
                  {permission !== 'granted' && permission !== 'unsupported' && (
                    <button className="btn btn-primary btn-sm" onClick={() => void requestNotifications()}>{permission === 'denied' ? 'Try again' : 'Enable notifications'}</button>
                  )}
                  <button className="btn btn-ghost btn-sm" onClick={() => void testReminder()}>Send test</button>
                </div>
              </div>

              {native && permission === 'granted' && exactAlarm.supported && !exactAlarm.granted && (
                <div className="settings-callout">
                  <BellRing size={18} />
                  <div>
                    <strong>Exact alarms are off</strong>
                    
                  </div>
                  <div className="callout-actions">
                    <button className="btn btn-primary btn-sm" onClick={() => void allowExactAlarms()}>Allow exact alarms</button>
                  </div>
                </div>
              )}

              <div className="settings-rows">
                <div className="settings-row">
                  <div><strong>Daily planning reminder</strong></div>
                  <div className="row-controls">
                    <input type="time" className="field field-time" value={settings.dailyReminder} onChange={(e) => updateSettings({ dailyReminder: e.target.value || '09:00' })} aria-label="Daily reminder time" />
                    <Switch checked={settings.dailyReminderOn} onChange={(v) => updateSettings({ dailyReminderOn: v })} label="Daily planning reminder" />
                  </div>
                </div>
                <div className="settings-row">
                  <div><strong>Play reminder sounds</strong><em className="settings-row-hint">Each list can pick its own sound when you edit the list.</em></div>
                  <Switch checked={settings.notificationSound} onChange={(v) => updateSettings({ notificationSound: v })} label="Play reminder sounds" />
                </div>
                <div className="settings-row">
                  <div><strong>Reminder sound</strong></div>
                  <div className="row-controls">
                    <select className="field settings-select" value={settings.reminderSound} onChange={(e) => updateSettings({ reminderSound: e.target.value })} aria-label="Reminder sound">
                      {SOUND_OPTIONS.map((sound) => <option key={sound.id} value={sound.id}>{sound.label}</option>)}
                    </select>
                    <button className="btn btn-ghost btn-sm" onClick={() => playSound(settings.reminderSound)} title="Play this sound"><Play size={13} /> Test</button>
                  </div>
                </div>
                <div className="settings-row">
                  <div><strong>Auto-start next session or break</strong><em className="settings-row-hint">After focus ends, the break starts by itself. After a break ends, the next focus starts. Long breaks follow your focus count.</em></div>
                  <Switch checked={!!settings.autoStartNext} onChange={(v) => updateSettings({ autoStartNext: v })} label="Auto-start next session or break" />
                </div>
                <div className="settings-row">
                  <div><strong>Show seconds in full screen timer</strong><em className="settings-row-hint">The full screen timer shows or hides the seconds digits.</em></div>
                  <Switch checked={settings.showSeconds !== false} onChange={(v) => updateSettings({ showSeconds: v })} label="Show seconds in full screen timer" />
                </div>
                <div className="settings-row">
                  <div><strong>Timer end sound</strong><em className="settings-row-hint">Plays when a Pomodoro or break ends.</em></div>
                  <div className="row-controls">
                    <select className="field settings-select" value={settings.timerSound} onChange={(e) => updateSettings({ timerSound: e.target.value })} aria-label="Timer end sound">
                      {SOUND_OPTIONS.map((sound) => <option key={sound.id} value={sound.id}>{sound.label}</option>)}
                    </select>
                    <button className="btn btn-ghost btn-sm" onClick={() => playSound(settings.timerSound)} title="Play this sound"><Play size={13} /> Test</button>
                  </div>
                </div>
                <div className="settings-row">
                  <div><strong>How reminders work</strong></div>
                  <span className="settings-badge"><Volume2 size={13} /> Local</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'integrations' && (
            <div className="settings-section">
              <div className="settings-section-head">
                <h3>External calendars</h3>
              </div>
              <p className="settings-hint">
                Paste a public iCal (.ics) link from Google Calendar, Outlook, Apple Calendar and more. Events in the next 90 days become tasks on the list you choose. Use Sync to fetch new changes.
              </p>
              <div className="calendar-feed-form">
                <label className="form-field">
                  <span>Calendar link</span>
                  <input
                    className="field"
                    value={feedUrl}
                    onChange={(e) => setFeedUrl(e.target.value)}
                    placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                    aria-label="Calendar link"
                  />
                </label>
                <div className="form-row-2">
                  <label className="form-field">
                    <span>Name <em>optional</em></span>
                    <input className="field" value={feedName} onChange={(e) => setFeedName(e.target.value)} placeholder="e.g. Work calendar" maxLength={32} aria-label="Calendar name" />
                  </label>
                  <label className="form-field">
                    <span>Save events to list</span>
                    <select className="field" value={selectedFeedList} onChange={(e) => setFeedList(e.target.value)} aria-label="List for synced events">
                      {data.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  </label>
                </div>
                <div className="calendar-feed-actions">
                  <button className="btn btn-primary btn-sm" onClick={() => void addFeed()} disabled={feedBusy !== null || !feedUrl.trim()}>
                    <Plus size={14} /> {feedBusy && feedBusy !== 'all' && !data.calendarFeeds.some((f) => f.id === feedBusy) ? 'Adding…' : 'Add calendar'}
                  </button>
                  {data.calendarFeeds.length > 0 && (
                    <button className="btn btn-soft btn-sm" onClick={() => void syncEveryFeed()} disabled={feedBusy !== null}>
                      <RefreshCw size={14} className={feedBusy === 'all' ? 'spin' : ''} /> {feedBusy === 'all' ? 'Syncing…' : 'Sync all calendars'}
                    </button>
                  )}
                </div>
              </div>

              {data.calendarFeeds.length === 0 ? (
                <p className="settings-hint">No calendar links yet. Add one above to turn its events into tasks.</p>
              ) : (
                <div className="calendar-feed-list">
                  {data.calendarFeeds.map((feed) => (
                    <div key={feed.id} className="calendar-feed-card">
                      <span className="feed-dot" style={{ background: feed.color }} />
                      <div className="feed-main">
                        <strong>{feed.name}</strong>
                        <span className="feed-url" title={feed.url}>{feed.url}</span>
                        <div className="feed-controls">
                          <label>
                            <span>List</span>
                            <select className="field field-select" value={feed.listId} onChange={(e) => updateCalendarFeed(feed.id, { listId: e.target.value })} aria-label={`List for ${feed.name}`}>
                              {data.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                            </select>
                          </label>
                          <span className={`feed-status ${feed.lastError ? 'is-error' : ''}`}>
                            {feed.lastError
                              ? feed.lastError
                              : feed.lastSyncedAt
                                ? `Synced ${timeAgo(feed.lastSyncedAt)} · ${feed.eventCount ?? 0} ${(feed.eventCount ?? 0) === 1 ? 'event' : 'events'} ahead`
                                : 'Not synced yet'}
                          </span>
                        </div>
                      </div>
                      <div className="feed-actions">
                        <button className="btn btn-ghost btn-sm" onClick={() => void syncOneFeed(feed.id)} disabled={feedBusy !== null}>
                          <RefreshCw size={14} className={feedBusy === feed.id ? 'spin' : ''} /> Sync
                        </button>
                        <button
                          className="icon-btn danger-hover"
                          onClick={() => {
                            if (window.confirm(`Remove “${feed.name}”? Its uncompleted synced tasks will be removed too.`)) deleteCalendarFeed(feed.id);
                          }}
                          aria-label={`Remove ${feed.name}`}
                          title="Remove calendar"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="settings-subhead">
                <h3>Take Tempo with you</h3>
              </div>
              <div className="integration-grid">
                <div className="integration-card">
                  <span className="integration-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><CalendarPlus size={20} /></span>
                  <div>
                    <h4>Calendar file (.ics)</h4>
                    <button className="btn btn-primary btn-sm" onClick={exportCalendar}><Download size={14} /> Download calendar file</button>
                  </div>
                </div>
                <div className="integration-card">
                  <span className="integration-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><Users size={20} /></span>
                  <div>
                    <h4>Shared lists</h4>
                    <button className="btn btn-ghost btn-sm" onClick={() => openModal({ type: 'share', listId: data.lists[1]?.id ?? data.lists[0].id })}>Open sharing</button>
                  </div>
                </div>
                <div className="integration-card">
                  <span className="integration-icon" style={{ background: '#f1edff', color: '#7c5cff' }}><Monitor size={20} /></span>
                  <div>
                    <h4>Browser helpers</h4>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="settings-section">
              <div className="settings-section-head">
                <h3>PIN lock</h3>
              </div>

              <div className="settings-callout">
                <Lock size={18} />
                <div>
                  <strong>{pinOn ? 'PIN lock is on' : 'PIN lock is off'}</strong>
                  
                </div>
                {pinOn && (
                  <div className="callout-actions">
                    <button className="btn btn-ghost btn-sm" onClick={() => { lockNow(); closeModal(); }}>Lock now</button>
                  </div>
                )}
              </div>

              <div className="pin-form">
                {pinOn && (
                  <label className="form-field">
                    <span>Current PIN</span>
                    <input type="password" inputMode="numeric" autoComplete="off" className="field" value={pinCurrent} onChange={(e) => { setPinCurrent(e.target.value); setPinError(''); setPinMsg(''); }} maxLength={12} placeholder="Enter current PIN" />
                  </label>
                )}
                <div className="form-row-2">
                  <label className="form-field">
                    <span>{pinOn ? 'New PIN' : 'PIN'}</span>
                    <input type="password" inputMode="numeric" autoComplete="off" className="field" value={pinNew} onChange={(e) => { setPinNew(e.target.value); setPinError(''); setPinMsg(''); }} maxLength={8} placeholder="4 to 8 digits" />
                  </label>
                  <label className="form-field">
                    <span>Confirm PIN</span>
                    <input type="password" inputMode="numeric" autoComplete="off" className="field" value={pinConfirm} onChange={(e) => { setPinConfirm(e.target.value); setPinError(''); setPinMsg(''); }} maxLength={8} placeholder="Repeat the PIN" onKeyDown={(e) => { if (e.key === 'Enter') void savePin(); }} />
                  </label>
                </div>
                {pinError && <div className="lock-error" role="alert">{pinError}</div>}
                {pinMsg && <div className="pin-success" role="status">{pinMsg}</div>}
                <div className="pin-actions">
                  <button className="btn btn-primary btn-sm" onClick={() => void savePin()}>{pinOn ? 'Change PIN' : 'Turn on PIN lock'}</button>
                  {pinOn && <button className="btn btn-danger-ghost btn-sm" onClick={() => void disablePin()}>Turn off PIN lock</button>}
                </div>
              </div>
            </div>
          )}

          {tab === 'data' && (
            <div className="settings-section">
              <div className="settings-section-head">
                <h3>Your workspace, in your hands</h3>
              </div>

              <div className="data-stats">
                <div><strong>{data.tasks.length}</strong><span>tasks</span></div>
                <div><strong>{data.lists.length}</strong><span>lists</span></div>
                <div><strong>{data.habits.length}</strong><span>habits</span></div>
                <div><strong>{data.focusSessions.length}</strong><span>focus sessions</span></div>
                <div><strong>{data.diaries.length}</strong><span>diary entries</span></div>
              </div>

              <div className="data-actions">
                <button className="data-action" onClick={exportBackup}>
                  <span className="integration-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><Download size={19} /></span>
                  <div><strong>Export all data</strong></div>
                  <ChevronRight size={16} />
                </button>
                <button className="data-action" onClick={() => importRef.current?.click()}>
                  <span className="integration-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><FileUp size={19} /></span>
                  <div><strong>Import backup</strong></div>
                  <ChevronRight size={16} />
                </button>
                <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(e) => onImportFile(e.target.files?.[0])} />
              </div>

              <div className="backup-block">
                <div className="settings-subhead backup-head">
                  <h3>Automatic backups on this device</h3>
                  <button className="btn btn-soft btn-sm" onClick={createLocalBackup}><DatabaseBackup size={14} /> Back up now</button>
                </div>
                <p className="settings-note">
                  Tempo keeps up to three copies on this phone and makes a new one about twice a day. For a copy outside the phone, use Export all data and save the file to Google Drive or another cloud drive.
                </p>
                {backups.length === 0 ? (
                  <p className="settings-note">No automatic backup yet. One will be saved after your next change.</p>
                ) : (
                  <ul className="backup-list">
                    {backups.map((backup) => (
                      <li key={backup.id} className="backup-row">
                        <span className="backup-icon"><DatabaseBackup size={16} /></span>
                        <div className="backup-info">
                          <strong>{timeAgo(new Date(backup.at).toISOString())}</strong>
                          <span>{backup.tasks} tasks · {backup.diaries} diary entries · {formatBackupSize(backup.size)}</span>
                        </div>
                        <button className="btn btn-ghost btn-sm" onClick={() => restoreLocal(backup)}><RotateCcw size={13} /> Restore</button>
                        <button className="icon-btn danger-hover" onClick={() => { deleteBackup(backup.id); refreshBackups(); }} aria-label="Delete backup" title="Delete backup"><Trash2 size={14} /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="danger-zone">
                <div>
                  <strong>Clear all data</strong>
                  
                </div>
                {confirmClear ? (
                  <div className="danger-confirm">
                    <button className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>Keep my data</button>
                    <button className="btn btn-danger btn-sm" onClick={doClear}>Clear everything</button>
                  </div>
                ) : (
                  <button className="btn btn-danger-ghost btn-sm" onClick={() => setConfirmClear(true)}><Trash2 size={14} /> Clear…</button>
                )}
              </div>

              <div className="danger-zone">
                <div>
                  <strong>Reset demo workspace</strong>
                  
                </div>
                {confirmReset ? (
                  <div className="danger-confirm">
                    <button className="btn btn-ghost btn-sm" onClick={() => setConfirmReset(false)}>Keep my data</button>
                    <button className="btn btn-danger btn-sm" onClick={doReset}>Reset everything</button>
                  </div>
                ) : (
                  <button className="btn btn-danger-ghost btn-sm" onClick={() => setConfirmReset(true)}><RotateCcw size={14} /> Reset…</button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="modal-actions-row settings-foot">
        
        <button className="btn btn-primary" onClick={closeModal}>Done</button>
      </div>
    </Modal>
  );
}
