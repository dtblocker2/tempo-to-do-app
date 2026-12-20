import * as chrono from 'chrono-node';
import { format } from 'date-fns';
import type { Priority, Repeat, TaskList } from '../types';
import { dateKey } from './date';

export interface ParsedTask {
  title: string;
  dueDate?: string;
  dueTime?: string;
  priority: Priority;
  tags: string[];
  listId?: string;
  repeat: Repeat;
  /** For “every 3 days” style requests. */
  repeatEvery?: number;
  durationMin?: number;
  matched: string[];
}

export interface ParseOptions {
  /** Treat spoken command words like "add task" and "remind me to" as instructions. */
  commands?: boolean;
}

const PRIORITY_WORDS: Record<string, Priority> = {
  high: 'high',
  urgent: 'high',
  medium: 'medium',
  med: 'medium',
  low: 'low',
  none: 'none',
  '1': 'high',
  '2': 'medium',
  '3': 'low',
  '4': 'none',
};

const REPEAT_WORDS: Record<string, Repeat> = {
  day: 'daily',
  daily: 'daily',
  weekday: 'weekdays',
  week: 'weekly',
  weekly: 'weekly',
  month: 'monthly',
  monthly: 'monthly',
  year: 'yearly',
  yearly: 'yearly',
};

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Turns a short sentence into task fields.
 * Examples: "Send deck tomorrow 3pm !high #work @Work for 45m"
 * Spoken example with commands on: "Add buy milk to Personal list tomorrow 6pm high priority".
 */
export function parseTaskInput(raw: string, lists: TaskList[], now = new Date(), options: ParseOptions = {}): ParsedTask {
  let text = raw.trim();
  const matched: string[] = [];
  let priority: Priority = 'none';
  const tags: string[] = [];
  let listId: string | undefined;
  let repeat: Repeat = 'none';
  let repeatEvery: number | undefined;
  let durationMin: number | undefined;

  const addTag = (tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    if (!tags.some((t) => t.toLowerCase() === clean.toLowerCase())) tags.push(clean);
    matched.push(`#${clean}`);
  };

  const setPriority = (word: string) => {
    const next = PRIORITY_WORDS[word.toLowerCase()];
    if (!next) return;
    priority = next;
    matched.push(`Priority: ${priority}`);
  };

  // Spoken commands, used by the quick-add box and voice input.
  if (options.commands) {
    text = text.replace(/^\s*(?:hey|hi|ok|okay)\s+tempo[\s,]+/i, '').trim();
    text = text.replace(/^\s*(?:please\s+)?(?:remind\s+me(?:\s+to)?|remember\s+to|note\s+to\s+self\s*:?)\b\s*/i, '');
    text = text.replace(
      /^\s*(?:please\s+|can\s+you\s+|could\s+you\s+|would\s+you\s+)?(?:add|create|make|new|set\s+up|put|log|write)\b\s*/i,
      '',
    );
    text = text.replace(
      /^\s*(?:(?:a|an|the|new|another|quick)\s+)*(?:task|todo|to-do|to\s+do|reminder|item|note)\b\s*(?:to\b\s*)?/i,
      '',
    );
  }

  // Priority: !high, !med, !low, !1 … !4
  text = text.replace(/(^|\s)!(high|urgent|medium|med|low|none|1|2|3|4)\b/gi, (_m, lead: string, word: string) => {
    setPriority(word);
    return lead;
  });

  // Spoken priority: "high priority", "priority low".
  text = text.replace(/\b(high|urgent|medium|med|low)\s+priority\b/gi, (_m, word: string) => {
    setPriority(word);
    return ' ';
  });
  text = text.replace(/\bpriority\s*[:=]?\s*(high|urgent|medium|med|low|none)\b/gi, (_m, word: string) => {
    if (!PRIORITY_WORDS[word.toLowerCase()]) return _m;
    setPriority(word);
    return ' ';
  });

  // Tags: #tag, and spoken "tag errands" or "tagged errands".
  text = text.replace(/(^|\s)#([\p{L}\d_-]+)/gu, (_m, lead: string, tag: string) => {
    addTag(tag);
    return lead;
  });
  text = text.replace(/(^|\s)(?:tagged|tag)\s+([\p{L}\d_-]+)\b/giu, (_m, lead: string, tag: string) => {
    addTag(tag);
    return lead;
  });

  // List: @Work (only when it matches a real list).
  text = text.replace(/(^|\s)@([\p{L}\d_-]+)/gu, (m, lead: string, name: string) => {
    const found = lists.find((l) => l.name.toLowerCase() === name.toLowerCase());
    if (!found) return m;
    listId = found.id;
    matched.push(`List: ${found.name}`);
    return lead;
  });

  // Spoken list phrases: "to Work list", "to list Work", "in the Personal list", "Work:".
  const listNames = lists
    .map((l) => l.name.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (listNames.length > 0) {
    const nameRe = `(${listNames.map(escapeRegex).join('|')})`;
    const assignList = (lead: string, name: string): string => {
      const found = lists.find((l) => l.name.toLowerCase() === name.toLowerCase());
      if (!found) return lead;
      if (!listId) {
        listId = found.id;
        matched.push(`List: ${found.name}`);
      }
      return lead;
    };
    const rules: RegExp[] = [
      new RegExp(`^(\\s*)list\\s+(?:the\\s+)?${nameRe}\\b`, 'i'),
      new RegExp(`^(\\s*)(?:the\\s+)?${nameRe}\\s+list\\b`, 'i'),
      new RegExp(`(^|\\s)(?:to|in|into|inside|under|for|on)\\s+(?:the\\s+)?(?:list\\s+)?${nameRe}(?:\\s+list)?\\b`, 'i'),
      new RegExp(`(^|\\s)(?:the\\s+)?${nameRe}\\s+list\\b`, 'i'),
      new RegExp(`^(\\s*)${nameRe}\\s*[:\\-–]\\s+`, 'i'),
    ];
    for (const rule of rules) {
      text = text.replace(rule, (_m, lead: string, name: string) => assignList(lead, name));
    }
  }

  // Repeat: only a clear request sets a repeat, so words like "weekly" or
  // "daily" in a task name stay in the title. Use "every week", "every day",
  // "repeat daily" or "repeat weekly".
  // “every 3 days”, “every 2 weeks”, “repeat every 6 months”.
  text = text.replace(/\b(?:repeat\s+)?every\s+(\d+)\s+(days?|weeks?|months?|years?)\b/i, (_m, count: string, unit: string) => {
    const n = Math.max(1, Math.min(365, parseInt(count, 10) || 1));
    const base = unit.toLowerCase().replace(/s$/, '');
    repeat = REPEAT_WORDS[`${base}`] ?? REPEAT_WORDS[`${base}ly`] ?? 'none';
    if (repeat !== 'none') {
      repeatEvery = n;
      matched.push(`Every ${n} ${base}${n === 1 ? '' : 's'}`);
    }
    return ' ';
  });
  if (repeat === 'none') {
    text = text.replace(/\bevery\s+(day|weekday|week|month|year)\b/i, (_m, unit: string) => {
      repeat = REPEAT_WORDS[unit.toLowerCase()] ?? 'none';
      if (repeat !== 'none') matched.push(`Repeats ${unit.toLowerCase()}`);
      return ' ';
    });
  }
  if (repeat === 'none') {
    text = text.replace(/\brepeats?\s+(daily|weekly|monthly|yearly|day|weekday|week|month|year)\b/i, (_m, word: string) => {
      repeat = REPEAT_WORDS[word.toLowerCase()] ?? 'none';
      if (repeat !== 'none') matched.push(`Repeats ${word.toLowerCase()}`);
      return ' ';
    });
  }

  // Duration: "for half an hour", "for an hour", "for 45m", "for 1.5h".
  text = text.replace(/\bfor\s+half\s+(?:an?\s+)?hour\b/i, () => {
    durationMin = 30;
    matched.push('30 min');
    return ' ';
  });
  text = text.replace(/\bfor\s+an?\s+hour\b/i, () => {
    durationMin = 60;
    matched.push('60 min');
    return ' ';
  });
  text = text.replace(/\bfor\s+(\d+(?:\.\d+)?)\s*(m|min|mins|minutes|h|hr|hrs|hours)\b/i, (_m, n: string, unit: string) => {
    const value = parseFloat(n);
    durationMin = unit.toLowerCase().startsWith('h') ? Math.round(value * 60) : Math.round(value);
    matched.push(`${durationMin} min`);
    return ' ';
  });

  let dueDate: string | undefined;
  let dueTime: string | undefined;

  const parseTimeToken = (value: string): number | null => {
    const match = value.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
    if (!match) return null;
    let hour = Number(match[1]);
    const minute = match[2] ? Number(match[2]) : 0;
    const meridiem = match[3];
    if (minute > 59) return null;
    if (meridiem === 'am') {
      if (hour === 12) hour = 0;
    } else if (meridiem === 'pm') {
      if (hour !== 12) hour += 12;
    }
    if (hour < 0 || hour > 23) return null;
    return hour * 60 + minute;
  };

  const formatTimeToken = (minutes: number): string => {
    const normalized = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
    return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
  };

  // A few friendly words that chrono treats loosely.
  if (/\btonight\b/i.test(text)) {
    dueDate = dateKey(now);
    dueTime = '20:00';
    matched.push('Today, 8:00 PM');
    text = text.replace(/\btonight\b/i, ' ');
  }
  if (/\b(noon|midday)\b/i.test(text)) {
    dueDate = dueDate ?? dateKey(now);
    dueTime = '12:00';
    matched.push('Today, 12:00 PM');
    text = text.replace(/\b(noon|midday)\b/i, ' ');
  }

  // Time range: "attend lecture from 11 to 13" becomes 11:00 for 2 hours.
  const rangeMatch = text.match(/\b(?:from\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:to|until|till|–|-)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i);
  if (rangeMatch) {
    const matchedText = rangeMatch[0];
    const accepted = /from/i.test(matchedText) || /:/.test(matchedText) || /am|pm/i.test(matchedText);
    if (accepted) {
      const start = parseTimeToken(rangeMatch[1]);
      const endRaw = parseTimeToken(rangeMatch[2]);
      if (start !== null && endRaw !== null) {
        let end = endRaw;
        if (end <= start) {
          end += 12 * 60;
          if (end <= start) end += 12 * 60;
        }
        const duration = end - start;
        if (duration > 0 && duration <= 24 * 60) {
          dueTime = formatTimeToken(start);
          durationMin = duration;
          matched.push(`${formatTimeToken(start)} – ${formatTimeToken(end)}`);
          text = text.replace(matchedText, ' ');
        }
      }
    }
  }

  if (!dueDate) {
    const results = chrono.parse(text, now, { forwardDate: true });
    if (results.length > 0) {
      const result = results[0];
      dueDate = format(result.start.date(), 'yyyy-MM-dd');
      if (result.start.isCertain('hour')) {
        dueTime = format(result.start.date(), 'HH:mm');
      }
      matched.push(format(result.start.date(), result.start.isCertain('hour') ? 'MMM d, h:mm a' : 'MMM d'));
      text = text.slice(0, result.index) + ' ' + text.slice(result.index + result.text.length);
    }
  }

  let title = text
    .replace(/\s+/g, ' ')
    .replace(/^[,\s;:.\-–—]+|[,\s;:.\-–—]+$/g, '')
    .trim();
  if (options.commands) {
    title = title.replace(/^(?:called|titled|named|saying|that\s+says|to|for|at|on|in|by)\b\s*/i, '').trim();
  }
  if (!title) title = raw.trim();

  return { title, dueDate, dueTime, priority, tags, listId, repeat, repeatEvery, durationMin, matched: Array.from(new Set(matched)) };
}
