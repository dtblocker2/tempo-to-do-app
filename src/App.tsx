import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ModalState, NavTarget, ViewMode } from './types';
import { hasPin, isUnlocked, markUnlocked } from './lib/lock';
import { useReminders } from './lib/reminders';
import { useStore, StoreProvider } from './lib/store';
import { getAccent } from './lib/theme';
import { UiContext, type UiContextValue } from './lib/ui';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { TaskDetail } from './components/TaskDetail';
import { QuickAddModal } from './components/QuickAddModal';
import { ListEditorModal } from './components/ListEditorModal';
import { FilterEditorModal } from './components/FilterEditorModal';
import { HabitEditorModal } from './components/HabitEditorModal';
import { HabitListModal } from './components/HabitListModal';
import { EventEditorModal } from './components/EventEditorModal';
import { WidgetConfigModal } from './components/WidgetConfigModal';
import { ShareModal } from './components/ShareModal';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { CommandPalette } from './components/CommandPalette';
import { LockScreen } from './components/LockScreen';
import { TimerWatcher } from './components/TimerWatcher';
import { ReminderPopup } from './components/ReminderPopup';
import { FocusFinishPrompt } from './components/FocusFinishPrompt';
import { ReopenPrompt } from './components/ReopenPrompt';
import { AndroidBridge } from './components/AndroidBridge';
import { WelcomeTour } from './components/WelcomeTour';
import { TimerPopup } from './components/TimerPopup';
import { TodayView } from './views/TodayView';
import { TaskListView } from './views/TaskListView';
import { CalendarView } from './views/CalendarView';
import { FocusView } from './views/FocusView';
import { HabitsView } from './views/HabitsView';
import { KanbanView } from './views/KanbanView';
import { AttendanceView } from './views/AttendanceView';
import { MoneyView } from './views/MoneyView';
import { CountdownView } from './views/CountdownView';
import { DiaryView } from './views/DiaryView';
import { LoansView } from './views/LoansView';
import { StatsView } from './views/StatsView';
import { GuideView } from './views/GuideView';
import { TrashView } from './views/TrashView';
import { AccountView } from './views/AccountView';

function ModalRouter({ modal }: { modal: ModalState }) {
  switch (modal.type) {
    case 'quickAdd':
      return <QuickAddModal />;
    case 'list':
      return <ListEditorModal listId={modal.listId} chore={modal.chore} />;
    case 'filter':
      return <FilterEditorModal filterId={modal.filterId} />;
    case 'habit':
      return <HabitEditorModal habitId={modal.habitId} period={modal.period} />;
    case 'habitList':
      return <HabitListModal />;
    case 'event':
      return <EventEditorModal eventId={modal.eventId} />;
    case 'widgetConfig':
      return <WidgetConfigModal widgetId={modal.widgetId} kind={modal.kind} />;
    case 'share':
      return <ShareModal listId={modal.listId} />;
    case 'settings':
      return <SettingsModal initialTab={modal.tab} />;
    case 'shortcuts':
      return <ShortcutsModal />;
    case 'command':
      return <CommandPalette />;
    default:
      return null;
  }
}

function AppShell() {
  const { data, notify, syncStaleCalendarFeeds } = useStore();
  const [nav, setNav] = useState<NavTarget>({ kind: 'home' });
  const [navHistory, setNavHistory] = useState<NavTarget[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedOccurrence, setSelectedOccurrence] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [modal, setModal] = useState<ModalState | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [locked, setLocked] = useState(() => hasPin() && !isUnlocked());
  const [showTour, setShowTour] = useState(() => {
    try {
      return localStorage.getItem('tempo.tour.v1') !== 'done';
    } catch {
      return false;
    }
  });

  useReminders(data, notify);

  // Auto-sync calendar feeds when the app opens, when it returns to the screen,
  // and about once a day after that. Old or failed feeds are tried again.
  const syncStaleRef = useRef(syncStaleCalendarFeeds);
  syncStaleRef.current = syncStaleCalendarFeeds;
  const hasFeedsRef = useRef(data.calendarFeeds.length > 0);
  hasFeedsRef.current = data.calendarFeeds.length > 0;
  useEffect(() => {
    const run = () => {
      if (!hasFeedsRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void syncStaleRef.current();
    };
    run();
    const id = window.setInterval(run, 30 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', run);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', run);
    };
  }, []);

  useEffect(() => {
    const onLock = () => setLocked(true);
    window.addEventListener('tempo-lock', onLock);
    return () => window.removeEventListener('tempo-lock', onLock);
  }, []);

  const settings = data.settings;
  useEffect(() => {
    const root = document.documentElement;
    const accent = getAccent(settings.accent);
    root.dataset.theme = settings.theme;
    root.dataset.density = settings.compact ? 'compact' : 'comfortable';
    root.style.setProperty('--accent', accent.value);
    root.style.setProperty('--accent-deep', accent.deep);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', settings.theme === 'dark' ? '#141726' : accent.value);
  }, [settings.theme, settings.accent, settings.compact]);

  const navigate = useCallback((next: NavTarget) => {
    setNav((prev) => {
      if (prev.kind !== next.kind || JSON.stringify(prev) !== JSON.stringify(next)) {
        setNavHistory((h) => {
          const last = h[h.length - 1];
          if (last && JSON.stringify(last) === JSON.stringify(prev)) return h;
          const nextH = [...h, prev];
          return nextH.length > 15 ? nextH.slice(nextH.length - 15) : nextH;
        });
      }
      return next;
    });
    setSelectedTaskId(null);
    if (window.innerWidth < 980) setSidebarOpen(false);
  }, []);

  const goBack = useCallback(() => {
    let popped = false;
    setNavHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      popped = true;
      setNav(prev);
      setSelectedTaskId(null);
      return h.slice(0, -1);
    });
    return popped;
  }, []);

  const openTask = useCallback((id: string | null, occurrenceDate: string | null = null) => {
    setSelectedTaskId(id);
    setSelectedOccurrence(id ? occurrenceDate : null);
  }, []);
  const openModal = useCallback((next: ModalState) => setModal(next), []);
  const closeModal = useCallback(() => setModal(null), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModal({ type: 'command' });
        return;
      }
      if (e.key === 'Escape') {
        if (!modal && selectedTaskId) setSelectedTaskId(null);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || modal) return;

      const key = e.key.toLowerCase();
      const go = (next: NavTarget) => {
        e.preventDefault();
        setNav(next);
        setSelectedTaskId(null);
      };

      if (key === 'n') {
        e.preventDefault();
        setModal({ type: 'quickAdd' });
      } else if (key === 't') go({ kind: 'home' });
      else if (key === 'c') go({ kind: 'calendar' });
      else if (key === 'f') go({ kind: 'focus' });
      else if (key === 'h') go({ kind: 'habits' });
      else if (key === 'm') go({ kind: 'kanban' });
      else if (key === 'a') go({ kind: 'attendance' });
      else if (key === 'b') go({ kind: 'money' });
      else if (key === 'd') go({ kind: 'countdown' });
      else if (key === 'e') go({ kind: 'diary' });
      else if (key === 'l') go({ kind: 'loans' });
      else if (key === 's') go({ kind: 'stats' });
      else if (e.key === '?') {
        e.preventDefault();
        setModal({ type: 'shortcuts' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, selectedTaskId]);

  const uiValue = useMemo<UiContextValue>(
    () => ({
      nav,
      navigate,
      goBack,
      selectedTaskId,
      openTask,
      viewMode,
      setViewMode,
      modal,
      openModal,
      closeModal,
      sidebarOpen,
      setSidebarOpen,
    }),
    [nav, navigate, goBack, selectedTaskId, openTask, viewMode, modal, openModal, closeModal, sidebarOpen],
  );

  const selectedExists = !!selectedTaskId && data.tasks.some((t) => t.id === selectedTaskId);

  const renderView = () => {
    switch (nav.kind) {
      case 'home':
        return <TodayView />;
      case 'smart':
      case 'list':
      case 'filter':
        return <TaskListView />;
      case 'calendar':
        return <CalendarView />;
      case 'focus':
        return <FocusView />;
      case 'habits':
        return <HabitsView />;
      case 'kanban':
        return <KanbanView />;
      case 'attendance':
        return <AttendanceView />;
      case 'money':
        return <MoneyView />;
      case 'countdown':
        return <CountdownView />;
      case 'diary':
        return <DiaryView />;
      case 'loans':
        return <LoansView />;
      case 'stats':
        return <StatsView />;
      case 'guide':
        return <GuideView />;
      case 'trash':
        return <TrashView />;
      case 'account':
        return <AccountView />;
      default:
        return null;
    }
  };

  if (locked) {
    return (
      <LockScreen
        onUnlock={() => {
          markUnlocked();
          setLocked(false);
        }}
      />
    );
  }

  return (
    <UiContext.Provider value={uiValue}>
      <div className="app">
        <TimerWatcher />
        <ReminderPopup />
        <FocusFinishPrompt />
        <ReopenPrompt />
        <AndroidBridge />
        <Sidebar />
        <div className="app-main">
          <Topbar />
          <div className="app-body">
            <main className="main-area">{renderView()}</main>
            {selectedExists && selectedTaskId && <TaskDetail taskId={selectedTaskId} occurrenceDate={selectedOccurrence ?? undefined} />}
          </div>
        </div>
        {modal && <ModalRouter modal={modal} />}
        {showTour && !modal && (
          <WelcomeTour
            onDone={() => {
              try { localStorage.setItem('tempo.tour.v1', 'done'); } catch { /* ignore */ }
              setShowTour(false);
            }}
          />
        )}
      </div>
    </UiContext.Provider>
  );
}

export default function App() {
  const popup = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('popup') === 'timer';
  if (popup) {
    return (
      <StoreProvider>
        <TimerPopup />
      </StoreProvider>
    );
  }
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
