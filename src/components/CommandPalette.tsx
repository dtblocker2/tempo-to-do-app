import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Circle,
  Filter,
  FolderPlus,
  HandCoins,
  Hourglass,
  NotebookPen,
  SquareKanban,
  UserCheck,
  Wallet,
  Inbox,
  Keyboard,
  Layers,
  List as ListIcon,
  ListFilter,
  Moon,
  Plus,
  Repeat2,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  Timer,
  TrendingUp,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import type { AppData, NavTarget } from '../types';
import { prettyDay, shortDate } from '../lib/date';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { ListGlyph } from './ListIcon';
import { Modal } from './Modal';

interface PaletteItem {
  id: string;
  group: 'Commands' | 'Tasks' | 'Lists' | 'Filters' | 'Diary' | 'Money';
  label: string;
  sub?: string;
  keywords?: string;
  icon: LucideIcon | 'list';
  color?: string;
  run: () => void;
}

export function CommandPalette() {
  const { data, updateSettings, notify } = useStore();
  const { closeModal, navigate, openModal, openTask } = useUi();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const go = (nav: NavTarget) => () => navigate(nav);
    const commands: PaletteItem[] = [
      { id: 'c-today', group: 'Commands', label: 'Go to Today', sub: 'Smart list', keywords: 'today home', icon: Sun, run: go({ kind: 'smart', id: 'today' }) },
      { id: 'c-inbox', group: 'Commands', label: 'Go to Inbox', sub: 'Smart list', keywords: 'inbox', icon: Inbox, run: go({ kind: 'smart', id: 'inbox' }) },
      { id: 'c-calendar', group: 'Commands', label: 'Open Calendar', sub: 'Month, week, day timeline, agenda', keywords: 'calendar schedule day timeline', icon: CalendarDays, run: go({ kind: 'calendar' }) },
      { id: 'c-focus', group: 'Commands', label: 'Open Focus timer', sub: 'Pomodoro', keywords: 'focus pomodoro timer', icon: Timer, run: go({ kind: 'focus' }) },
      { id: 'c-habits', group: 'Commands', label: 'Open Habits', sub: 'Habit tracker', keywords: 'habits routines', icon: Repeat2, run: go({ kind: 'habits' }) },
      { id: 'c-kanban', group: 'Commands', label: 'Open Kanban tasker', sub: 'Custom boards and columns', keywords: 'kanban board columns tasks', icon: SquareKanban, run: go({ kind: 'kanban' }) },
      { id: 'c-attendance', group: 'Commands', label: 'Open Attendance', sub: 'Daily attendance log', keywords: 'attendance work present leave absent', icon: UserCheck, run: go({ kind: 'attendance' }) },
      { id: 'c-money', group: 'Commands', label: 'Open Money tracker', sub: 'Spending, income, wishlist', keywords: 'money budget expenses income wishlist savings', icon: Wallet, run: go({ kind: 'money' }) },
      { id: 'c-countdown', group: 'Commands', label: 'Open Countdowns', sub: 'Important dates', keywords: 'countdown events dates', icon: Hourglass, run: go({ kind: 'countdown' }) },
      { id: 'c-diary', group: 'Commands', label: 'Open Diary', sub: 'Markdown and LaTeX journal', keywords: 'diary journal notes latex math write', icon: NotebookPen, run: go({ kind: 'diary' }) },
      { id: 'c-loans', group: 'Commands', label: 'Open Borrowed & lent', sub: 'Items lent and borrowed', keywords: 'loans borrowed lent items', icon: HandCoins, run: go({ kind: 'loans' }) },
      { id: 'c-stats', group: 'Commands', label: 'Open Statistics', sub: 'Progress and trends', keywords: 'statistics stats charts progress', icon: TrendingUp, run: go({ kind: 'stats' }) },
      { id: 'c-trash', group: 'Commands', label: 'Open Trash', sub: 'Deleted tasks and diary entries', keywords: 'trash deleted restore remove', icon: Trash2, run: go({ kind: 'trash' }) },
      { id: 'c-add', group: 'Commands', label: 'Add a task', sub: 'Quick capture with natural language', keywords: 'new task add create', icon: Plus, run: () => openModal({ type: 'quickAdd' }) },
      { id: 'c-list', group: 'Commands', label: 'Create a new list', sub: 'List editor', keywords: 'new list folder project', icon: FolderPlus, run: () => openModal({ type: 'list' }) },
      { id: 'c-filter', group: 'Commands', label: 'Create a smart filter', sub: 'Filter builder', keywords: 'new filter view', icon: ListFilter, run: () => openModal({ type: 'filter' }) },
      { id: 'c-habit', group: 'Commands', label: 'Create a habit', sub: 'Habit editor', keywords: 'new habit routine', icon: Repeat2, run: () => openModal({ type: 'habit' }) },
      { id: 'c-event', group: 'Commands', label: 'Create a countdown', sub: 'Countdown editor', keywords: 'new countdown event', icon: Hourglass, run: () => openModal({ type: 'event' }) },
      { id: 'c-settings', group: 'Commands', label: 'Open Settings', sub: 'Appearance, reminders, data', keywords: 'settings preferences theme', icon: Settings, run: () => openModal({ type: 'settings' }) },
      { id: 'c-shortcuts', group: 'Commands', label: 'Keyboard shortcuts', sub: 'Shortcut sheet', keywords: 'keys help shortcuts', icon: Keyboard, run: () => openModal({ type: 'shortcuts' }) },
      {
        id: 'c-theme',
        group: 'Commands',
        label: data.settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        sub: 'Appearance',
        keywords: 'theme dark light mode appearance',
        icon: data.settings.theme === 'dark' ? Sun : Moon,
        run: () => {
          const next = data.settings.theme === 'dark' ? 'light' : 'dark';
          updateSettings({ theme: next });
          notify(`${next === 'dark' ? 'Dark' : 'Light'} theme on`, 'success');
        },
      },
    ];

    const listName = (id: string) => data.lists.find((l) => l.id === id)?.name ?? 'Inbox';
    const taskItems: PaletteItem[] = [...data.tasks]
      .sort((a, b) => Number(a.completed) - Number(b.completed) || a.order - b.order)
      .map((task) => {
        const list = data.lists.find((l) => l.id === task.listId);
        return {
          id: `t-${task.id}`,
          group: 'Tasks' as const,
          label: task.title,
          sub: `${listName(task.listId)} · ${task.completed ? 'Completed' : task.dueDate ? shortDate(task.dueDate) : 'No date'}`,
          keywords: `${task.title} ${task.tags.join(' ')} ${task.notes} ${listName(task.listId)}`,
          icon: task.completed ? CheckCircle2 : Circle,
          color: list?.color,
          run: () => {
            navigate({ kind: 'list', id: task.listId });
            openTask(task.id);
          },
        };
      });

    const listItems: PaletteItem[] = data.lists.map((list) => ({
      id: `l-${list.id}`,
      group: 'Lists' as const,
      label: list.name,
      sub: list.description || 'List',
      keywords: `list ${list.name}`,
      icon: 'list',
      color: list.color,
      run: go({ kind: 'list', id: list.id }),
    }));

    const filterItems: PaletteItem[] = data.filters.map((filter) => ({
      id: `f-${filter.id}`,
      group: 'Filters' as const,
      label: filter.name,
      sub: 'Saved filter',
      keywords: `filter ${filter.name}`,
      icon: SlidersHorizontal,
      run: go({ kind: 'filter', id: filter.id }),
    }));

    // Diary text and money records, so one search finds everything. Locked diary entries stay private.
    const diaryItems: PaletteItem[] = data.diaries
      .filter((entry) => !entry.locked)
      .map((entry) => {
        const body = entry.content.replace(/[#>*`_$\\]/g, ' ').replace(/\s+/g, ' ').trim();
        const label = entry.title.trim() || body.slice(0, 60) || prettyDay(entry.date);
        return {
          id: `d-${entry.id}`,
          group: 'Diary' as const,
          label,
          sub: `Diary · ${prettyDay(entry.date)}${entry.tags?.length ? ` · ${entry.tags.map((t) => `#${t}`).join(' ')}` : ''}`,
          keywords: `${entry.title} ${body} ${(entry.tags ?? []).join(' ')}`,
          icon: NotebookPen,
          run: go({ kind: 'diary' }),
        };
      });

    const moneyItems: PaletteItem[] = data.transactions.map((tx) => ({
      id: `m-${tx.id}`,
      group: 'Money' as const,
      label: tx.note.trim() || tx.category || (tx.type === 'income' ? 'Income' : 'Expense'),
      sub: `Money · ${tx.type === 'income' ? '+' : '-'}₹${tx.amount.toFixed(2)} · ${tx.category} · ${shortDate(tx.date)}`,
      keywords: `${tx.note} ${tx.category} ${tx.type} ${tx.date} ${tx.amount}`,
      icon: Wallet,
      run: go({ kind: 'money' }),
    }));

    return [...commands, ...taskItems, ...listItems, ...filterItems, ...diaryItems, ...moneyItems];
  }, [data, navigate, openModal, openTask, updateSettings, notify]);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) {
      return [
        ...items.filter((i) => i.group === 'Commands'),
        ...items.filter((i) => i.group === 'Tasks' && !data.tasks.find((t) => `t-${t.id}` === i.id)?.completed).slice(0, 5),
        ...items.filter((i) => i.group === 'Lists'),
      ];
    }
    return items.filter((item) => `${item.label} ${item.sub ?? ''} ${item.keywords ?? ''}`.toLowerCase().includes(q));
  }, [items, q, data.tasks]);

  useEffect(() => {
    setActive(0);
  }, [q]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const execute = (item: PaletteItem | undefined) => {
    if (!item) return;
    closeModal();
    item.run();
  };

  const groups: PaletteItem['group'][] = ['Commands', 'Tasks', 'Lists', 'Filters', 'Diary', 'Money'];
  let flatIndex = -1;

  return (
    <Modal onClose={closeModal} size="lg" className="command-modal" headerRight={<span />}>
      <div className="command-search">
        <Search size={18} />
        <input
          ref={inputRef}
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              execute(filtered[active]);
            }
          }}
          placeholder="Search tasks, diary, money, lists, or type a command…"
          aria-label="Search all data and commands"
        />
        <kbd>Esc</kbd>
      </div>

      <div className="command-results" ref={listRef}>
        {filtered.length === 0 && (
          <div className="command-empty">
            <span><Search size={22} /></span>
            <strong>No matches for “{query}”</strong>
          </div>
        )}
        {groups.map((group) => {
          const groupItems = filtered.filter((i) => i.group === group);
          if (groupItems.length === 0) return null;
          return (
            <div key={group} className="command-group">
              <div className="command-group-title">{group}</div>
              {groupItems.map((item) => {
                flatIndex += 1;
                const index = flatIndex;
                const isActive = index === active;
                const Icon = item.icon === 'list' ? ListIcon : item.icon;
                return (
                  <button
                    key={item.id}
                    data-index={index}
                    className={`command-item ${isActive ? 'is-active' : ''}`}
                    onMouseMove={() => setActive(index)}
                    onClick={() => execute(item)}
                  >
                    <span className="command-icon" style={{ color: item.color, background: item.color ? `${item.color}18` : undefined }}>
                      {item.icon === 'list' ? <ListGlyph name={data.lists.find((l) => `l-${l.id}` === item.id)?.icon ?? 'Folder'} size={16} /> : <Icon size={16} />}
                    </span>
                    <span className="command-text">
                      <strong>{item.label}</strong>
                      {item.sub && <em>{item.sub}</em>}
                    </span>
                    {isActive && <span className="command-enter">↵</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="command-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
        <span><kbd>↵</kbd> open</span>
        <span><kbd>Esc</kbd> close</span>
        <span className="command-foot-brand"><ListFilter size={13} /> {filtered.length} results</span>
      </div>
    </Modal>
  );
}
