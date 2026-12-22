import type { AppData, NavTarget } from '../types';
import { dateKey } from './date';

export const smartMeta: Record<string, { label: string; sub: string }> = {
  today: { label: 'Today’s tasks', sub: 'What deserves your attention today.' },
  inbox: { label: 'Inbox', sub: 'Things to sort, soon or someday.' },
  next7: { label: 'Next 7 days', sub: 'A gentle look at the week ahead.' },
  all: { label: 'All tasks', sub: 'Everything on your plate, in one place.' },
  completed: { label: 'Completed', sub: 'A record of the things you finished.' },
  wontdo: { label: 'Won\'t do', sub: 'Things you chose not to do. Think twice before clearing.' },
};

export function navTitle(nav: NavTarget, data: AppData): string {
  switch (nav.kind) {
    case 'home':
      return 'Overview';
    case 'smart':
      return smartMeta[nav.id]?.label ?? 'Tasks';
    case 'list':
      return data.lists.find((l) => l.id === nav.id)?.name ?? 'List';
    case 'filter':
      return data.filters.find((f) => f.id === nav.id)?.name ?? 'Filter';
    case 'calendar':
      return 'Calendar';
    case 'focus':
      return 'Focus';
    case 'habits':
      return 'Habits';
    case 'kanban':
      return 'Kanban tasker';
    case 'attendance':
      return 'Attendance';
    case 'money':
      return 'Money';
    case 'countdown':
      return 'Countdowns';
    case 'diary':
      return 'Diary';
    case 'loans':
      return 'Borrowed & lent';
    case 'stats':
      return 'Statistics';
    case 'guide':
      return 'Guide';
    case 'trash':
      return 'Trash';
    case 'account':
      return 'My account';
    default:
      return 'Tempo';
  }
}

export function smartCount(id: string, data: AppData): number {
  const today = dateKey();
  const weekEnd = dateKey(new Date(Date.now() + 6 * 86400_000));
  const active = data.tasks.filter((t) => !t.completed);
  switch (id) {
    case 'today':
      return active.filter((t) => t.dueDate && t.dueDate <= today).length;
    case 'inbox':
      return active.filter((t) => t.listId === 'inbox').length;
    case 'next7':
      return active.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd).length;
    case 'all':
      return active.length;
    case 'completed':
      return data.tasks.filter((t) => t.completed).length;
    case 'wontdo':
      return data.tasks.filter((t) => !!t.wontDo).length;
    default:
      return 0;
  }
}
