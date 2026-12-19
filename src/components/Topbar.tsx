import { useEffect, useState } from 'react';
import { Bell, BellRing, Command, Menu, Search } from 'lucide-react';
import {
  getNotificationPermission,
  initAndroidNotifications,
  isNative,
  requestAndroidResync,
  requestNotificationPermission,
  sendAndroidConfirmation,
  type NotifPermission,
} from '../lib/android';
import { navTitle } from '../lib/nav';
import { currentUser, useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { Avatar } from './Avatar';

export function Topbar() {
  const { data, notify } = useStore();
  const { nav, openModal, setSidebarOpen } = useUi();
  const [permission, setPermission] = useState<NotifPermission>(() =>
    isNative() ? 'default' : typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  useEffect(() => {
    let alive = true;
    void getNotificationPermission().then((value) => {
      if (alive) setPermission(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  const me = currentUser(data);

  const handleBell = async () => {
    if (permission === 'unsupported') {
      notify('This browser does not support desktop notifications.');
      return;
    }
    if (permission === 'granted') {
      notify(
        isNative()
          ? 'Notifications are on. Reminders arrive even when Tempo is closed.'
          : 'Notifications are on. Reminders will appear here while Tempo is open.',
      );
      return;
    }
    if (permission === 'denied') {
      notify(
        isNative()
          ? 'Notifications are blocked. Allow them in your phone’s app settings.'
          : 'Notifications are blocked. Allow them in your browser’s site settings.',
        'warning',
      );
      return;
    }
    try {
      if (isNative()) {
        const result = await requestNotificationPermission();
        setPermission(result);
        if (result === 'granted') {
          await initAndroidNotifications();
          notify('Android notifications are on.', 'success');
          await sendAndroidConfirmation();
          requestAndroidResync();
        } else {
          notify('Notifications were not enabled. In-app reminders still work.');
        }
        return;
      }
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        notify('Desktop notifications are on.', 'success');
        new Notification('Tempo reminders are on', { body: 'We will nudge you when a task is due.' });
      } else {
        notify('Notifications were not enabled. In-app reminders still work.');
      }
    } catch {
      notify('Could not request notification permission here.');
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="icon-btn menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
          <Menu size={19} />
        </button>
        <div className="crumbs">
          <span className="crumb-root">Workspace</span>
          <span className="crumb-sep">/</span>
          <span className="crumb-current">{navTitle(nav, data)}</span>
        </div>
      </div>
      <div className="topbar-right">
        <button className="search-trigger" onClick={() => openModal({ type: 'command' })} aria-label="Search tasks and commands">
          <Search size={16} />
          <span>Search</span>
          <kbd><Command size={11} />K</kbd>
        </button>
        <button className="icon-btn bell-btn" onClick={handleBell} aria-label="Notification settings" title={permission === 'granted' ? 'Notifications are on' : 'Turn on notifications'}>
          {permission === 'granted' ? <BellRing size={18} /> : <Bell size={18} />}
        </button>
        <button className="topbar-avatar" onClick={() => openModal({ type: 'settings' })} aria-label="Open settings">
          <Avatar person={me} size={32} />
        </button>
      </div>
    </header>
  );
}
