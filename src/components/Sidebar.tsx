import {
  CalendarDays,
  CalendarRange,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Hourglass,
  SquareKanban,
  User,
  UserCheck,
  Wallet,
  HandCoins,
  Inbox,
  Layers,
  ListFilter,
  Lock,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Repeat2,
  Settings,
  Sparkles,
  Trash2,
  Sun,
  Timer,
  TrendingUp,
  X,
} from 'lucide-react';
import type { NavTarget } from '../types';
import { smartCount, smartMeta } from '../lib/nav';
import { currentUser, useStore } from '../lib/store';
import { choreTaskIdSet } from '../lib/chores';
import { useUi } from '../lib/ui';
import { dateKey } from '../lib/date';
import { hasPin, lockNow } from '../lib/lock';
import { pruneTrash } from '../lib/trash';
import { Logo } from './Logo';
import { ListGlyph } from './ListIcon';
import { Avatar } from './Avatar';
import { useEffect, useState } from 'react';

const SMART_ITEMS: { id: 'today' | 'inbox' | 'next7' | 'all' | 'completed' | 'wontdo'; icon: typeof Sun }[] = [
  { id: 'today', icon: Sun },
  { id: 'inbox', icon: Inbox },
  { id: 'next7', icon: CalendarRange },
  { id: 'all', icon: Layers },
  { id: 'completed', icon: CheckCheck },
  { id: 'wontdo', icon: X },
];

const TOOLS: { nav: NavTarget; label: string; icon: typeof Sun }[] = [
  { nav: { kind: 'calendar' }, label: 'Calendar', icon: CalendarDays },
  { nav: { kind: 'focus' }, label: 'Focus timer', icon: Timer },
  { nav: { kind: 'habits' }, label: 'Habits', icon: Repeat2 },
  { nav: { kind: 'kanban' }, label: 'Kanban tasker', icon: SquareKanban },
  { nav: { kind: 'attendance' }, label: 'Attendance', icon: UserCheck },
  { nav: { kind: 'money' }, label: 'Money', icon: Wallet },
  { nav: { kind: 'countdown' }, label: 'Countdowns', icon: Hourglass },
  { nav: { kind: 'diary' }, label: 'Diary', icon: NotebookPen },
  { nav: { kind: 'loans' }, label: 'Borrowed & lent', icon: HandCoins },
  { nav: { kind: 'stats' }, label: 'Statistics', icon: TrendingUp },
  { nav: { kind: 'guide' }, label: 'Guide', icon: Sparkles },
  { nav: { kind: 'trash' }, label: 'Trash', icon: Trash2 },
  { nav: { kind: 'account' }, label: 'My account', icon: User },
];

export function Sidebar() {
  const { data } = useStore();
  const { nav, navigate, openModal, sidebarOpen, setSidebarOpen } = useUi();
  const today = dateKey();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const zone = data.settings.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  let clock = '';
  let zoneLabel = zone.split('/').pop()?.replace(/_/g, ' ') ?? 'Local';
  try {
    clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(now);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(now);
    zoneLabel = parts.find((p) => p.type === 'timeZoneName')?.value ?? zoneLabel;
  } catch {
    clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(now);
  }

  const choreIds = choreTaskIdSet(data.lists, data.tasks);
  const normalTasks = data.tasks.filter((t) => !choreIds.has(t.id));
  const choreLists = data.lists.filter((l) => l.chore);
  const normalLists = data.lists.filter((l) => !l.chore);
  const todayActive = normalTasks.filter((t) => !t.completed && t.dueDate && t.dueDate <= today).length;
  const doneToday = normalTasks.filter((t) => t.completed && (t.completedAt ? dateKey(new Date(t.completedAt)) === today : t.dueDate === today)).length;
  const totalToday = todayActive + doneToday;
  const progress = totalToday === 0 ? 0 : Math.round((doneToday / totalToday) * 100);
  const me = currentUser(data);
  const trashCount = pruneTrash(data.trash).length;

  const go = (target: NavTarget) => {
    navigate(target);
    setSidebarOpen(false);
  };

  const isActive = (target: NavTarget): boolean => {
    if (nav.kind !== target.kind) return false;
    if ('id' in target) return (nav as { id?: string }).id === target.id;
    return true;
  };

  return (
    <>
      {sidebarOpen && <div className="sidebar-scrim" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="sidebar-top">
          <Logo />
          <button className="icon-btn sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-actions">
          <button className="quick-add-btn" onClick={() => openModal({ type: 'quickAdd' })}>
            <span className="quick-add-icon"><Plus size={17} /></span>
            <span>Add a task</span>
            <kbd>N</kbd>
          </button>
          <button className="sidebar-search" onClick={() => openModal({ type: 'command' })}>
            <Sparkles size={15} />
            <span>Search or jump to…</span>
            <kbd>⌘K</kbd>
          </button>
        </div>

        <div className="sidebar-scroll">
          <nav className="nav-section" aria-label="Overview home">
            <button
              className={`nav-item ${nav.kind === 'home' ? 'is-active' : ''}`}
              onClick={() => go({ kind: 'home' })}
              title="Tasks, habits, goals, events and your next moment for today"
            >
              <Sparkles size={17} strokeWidth={2} />
              <span className="nav-label">Overview</span>
            </button>
          </nav>

          <nav className="nav-section" aria-label="Smart lists">
            {SMART_ITEMS.map(({ id, icon: Icon }) => {
              const target: NavTarget = { kind: 'smart', id };
              const active = isActive(target);
              const count = smartCount(id, data);
              return (
                <button key={id} className={`nav-item ${active ? 'is-active' : ''}`} onClick={() => go(target)} title={smartMeta[id]?.sub}>
                  <Icon size={17} strokeWidth={2} />
                  <span className="nav-label">{smartMeta[id]?.label}</span>
                  {count > 0 && <span className={`nav-count ${id === 'today' ? 'nav-count-accent' : ''}`}>{count}</span>}
                </button>
              );
            })}
          </nav>

          <div className="nav-heading">
            <span>My lists</span>
            <button className="mini-icon-btn" onClick={() => openModal({ type: 'list' })} aria-label="New list" title="New list">
              <Plus size={15} />
            </button>
          </div>
          <nav className="nav-section" aria-label="My lists">
            {normalLists.map((list) => {
              const target: NavTarget = { kind: 'list', id: list.id };
              const count = data.tasks.filter((t) => !t.completed && t.listId === list.id).length;
              return (
                <div key={list.id} className={`nav-item-wrap ${isActive(target) ? 'is-active' : ''}`}>
                  <button className="nav-item nav-item-list" onClick={() => go(target)}>
                    <span className="list-glyph" style={{ background: `${list.color}1c`, color: list.color }}>
                      <ListGlyph name={list.icon} size={15} />
                    </span>
                    <span className="nav-label">{list.name}</span>
                    {count > 0 && <span className="nav-count">{count}</span>}
                  </button>
                  <button
                    className="nav-edit"
                    onClick={() => openModal({ type: 'list', listId: list.id })}
                    aria-label={`Edit ${list.name}`}
                    title={`Edit ${list.name}`}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                </div>
              );
            })}
          </nav>

          <div className="nav-heading">
            <span>Chores</span>
            <button className="mini-icon-btn" onClick={() => openModal({ type: 'list', chore: true })} aria-label="New chore list" title="New chore list">
              <Plus size={15} />
            </button>
          </div>
          <nav className="nav-section" aria-label="Chores">
            {choreLists.length === 0 && <div className="nav-empty">No chore lists yet.</div>}
            {choreLists.map((list) => {
              const target: NavTarget = { kind: 'list', id: list.id };
              const count = data.tasks.filter((t) => !t.completed && t.listId === list.id).length;
              return (
                <div key={list.id} className={`nav-item-wrap ${isActive(target) ? 'is-active' : ''}`}>
                  <button className="nav-item nav-item-list" onClick={() => go(target)} title="Optional chores. Not counted in statistics.">
                    <span className="list-glyph" style={{ background: `${list.color}1c`, color: list.color }}>
                      <ListGlyph name={list.icon} size={15} />
                    </span>
                    <span className="nav-label">{list.name}</span>
                    {count > 0 && <span className="nav-count">{count}</span>}
                  </button>
                  <button
                    className="nav-edit"
                    onClick={() => openModal({ type: 'list', listId: list.id })}
                    aria-label={`Edit ${list.name}`}
                    title={`Edit ${list.name}`}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                </div>
              );
            })}
          </nav>

          <div className="nav-heading">
            <span>Filters</span>
            <button className="mini-icon-btn" onClick={() => openModal({ type: 'filter' })} aria-label="New filter" title="New filter">
              <Plus size={15} />
            </button>
          </div>
          <nav className="nav-section" aria-label="Filters">
            {data.filters.length === 0 && <div className="nav-empty">No saved filters yet.</div>}
            {data.filters.map((filter) => {
              const target: NavTarget = { kind: 'filter', id: filter.id };
              return (
                <button key={filter.id} className={`nav-item ${isActive(target) ? 'is-active' : ''}`} onClick={() => go(target)}>
                  <ListFilter size={16} />
                  <span className="nav-label">{filter.name}</span>
                </button>
              );
            })}
          </nav>

          <div className="nav-heading">
            <span>Make space</span>
          </div>
          <nav className="nav-section" aria-label="Productivity tools">
            {TOOLS.map(({ nav: target, label, icon: Icon }) => (
              <button key={label} className={`nav-item ${isActive(target) ? 'is-active' : ''}`} onClick={() => go(target)}>
                <Icon size={17} strokeWidth={2} />
                <span className="nav-label">{label}</span>
                {target.kind === 'calendar' && <ChevronRight size={14} className="nav-chevron" />}
                {target.kind === 'trash' && trashCount > 0 && <span className="nav-count">{trashCount}</span>}
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-foot">
          <div className="rhythm-card">
            <div className="rhythm-ring" style={{ background: `conic-gradient(var(--accent) ${progress * 3.6}deg, var(--surface-3) 0deg)` }}>
              <span>{progress}%</span>
            </div>
            <div className="rhythm-text">
              <strong>Today’s rhythm</strong>
              <span>{totalToday === 0 ? 'A clear day ahead.' : `${doneToday} of ${totalToday} tasks wrapped up`}</span>
              <span className="rhythm-clock" title={`Time zone: ${zone}`}>{clock} · {zoneLabel}</span>
            </div>
          </div>
          <div className="profile-row">
            <div className="profile-id" onClick={() => openModal({ type: 'settings' })} role="button" tabIndex={0}>
              <Avatar person={me} size={34} />
              <div>
                <strong>{me?.name ?? 'You'}</strong>
                <span>Personal workspace</span>
              </div>
            </div>
            {hasPin() && (
              <button className="icon-btn" onClick={() => { lockNow(); setSidebarOpen(false); }} aria-label="Lock Tempo" title="Lock Tempo">
                <Lock size={17} />
              </button>
            )}
            <button className="icon-btn" onClick={() => openModal({ type: 'settings' })} aria-label="Open settings" title="Settings">
              <Settings size={17} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
