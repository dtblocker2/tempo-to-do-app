import type { WidgetDensity, WidgetDye, WidgetTheme, WidgetTone } from '../types';

export interface WidgetThemeOption {
  id: WidgetTheme;
  label: string;
}

export interface WidgetDyeOption {
  id: WidgetDye;
  label: string;
  accent: string;
  deep: string;
}

export interface WidgetToneOption {
  id: WidgetTone;
  label: string;
  hint: string;
}

export interface WidgetDensityOption {
  id: WidgetDensity;
  label: string;
  hint: string;
}

export interface WidgetFontOption {
  id: string;
  label: string;
  scale: number;
}

export interface WidgetPalette {
  background: string;
  text: string;
  muted: string;
  done: string;
  surface: string;
  border: string;
  title: string;
  onAccent: string;
}

export const WIDGET_THEMES: WidgetThemeOption[] = [
  { id: 'minimalist', label: 'Minimalist' },
  { id: 'brutalist', label: 'Brutalist' },
  { id: 'simple', label: 'Simple' },
];

/** Twelve Minecraft dye colours. The hex values mirror WidgetStyle.java on Android. */
export const MINECRAFT_DYES: WidgetDyeOption[] = [
  { id: 'white', label: 'White dye', accent: '#C9D1DC', deep: '#AAB4C3' },
  { id: 'orange', label: 'Orange dye', accent: '#F9801D', deep: '#D96A0C' },
  { id: 'magenta', label: 'Magenta dye', accent: '#C74EBD', deep: '#A63A9D' },
  { id: 'light_blue', label: 'Light blue dye', accent: '#3AB3DA', deep: '#2496BC' },
  { id: 'yellow', label: 'Yellow dye', accent: '#FED83D', deep: '#E6BC18' },
  { id: 'lime', label: 'Lime dye', accent: '#80C71F', deep: '#68A912' },
  { id: 'pink', label: 'Pink dye', accent: '#F38BAA', deep: '#DB6B8D' },
  { id: 'gray', label: 'Gray dye', accent: '#474F52', deep: '#343A3D' },
  { id: 'cyan', label: 'Cyan dye', accent: '#169C9C', deep: '#0C8080' },
  { id: 'purple', label: 'Purple dye', accent: '#8932B8', deep: '#6E2398' },
  { id: 'blue', label: 'Blue dye', accent: '#3C44AA', deep: '#2D348C' },
  { id: 'red', label: 'Red dye', accent: '#B02E26', deep: '#8F221C' },
];

export const WIDGET_TONES: WidgetToneOption[] = [
  { id: 'light', label: 'Light', hint: 'Bright card on any wallpaper' },
  { id: 'dark', label: 'Dark', hint: 'Easy on the eyes at night' },
  { id: 'auto', label: 'Auto', hint: 'Follows the phone night mode' },
];

export const WIDGET_DENSITIES: WidgetDensityOption[] = [
  { id: 'compact', label: 'Compact', hint: 'More rows, tighter spacing' },
  { id: 'comfortable', label: 'Comfortable', hint: 'Balanced spacing' },
  { id: 'roomy', label: 'Roomy', hint: 'More air, titles can wrap' },
];

export const WIDGET_FONT_SIZES: WidgetFontOption[] = [
  { id: 'small', label: 'Small', scale: 0.86 },
  { id: 'normal', label: 'Normal', scale: 1 },
  { id: 'large', label: 'Large', scale: 1.2 },
];

export interface TaskWidgetFilterOption {
  id: string;
  label: string;
  hint: string;
}

/** Built-in task list widget filters. Android resolves the same ids in TaskListWidgetProvider.java. */
export const TASK_WIDGET_BUILTIN_FILTERS: TaskWidgetFilterOption[] = [
  { id: 'all', label: 'All tasks', hint: 'Every open task' },
  { id: 'today', label: 'Today', hint: 'Due today and overdue' },
  { id: 'overdue', label: 'Overdue', hint: 'Past the due date' },
  { id: 'next7', label: 'Next 7 days', hint: 'Due in the next week' },
  { id: 'high', label: 'High priority', hint: 'High priority tasks only' },
  { id: 'nodate', label: 'No date', hint: 'Tasks without a due date' },
  { id: 'completed', label: 'Completed', hint: 'Recently completed tasks' },
];

/** Per-widget options for the Habits, Timeline, Money and Heatmap widgets. Android checks the same ids. */
export const HABIT_WIDGET_FILTERS: TaskWidgetFilterOption[] = [
  { id: 'all', label: 'All habits', hint: 'Every habit scheduled today' },
  { id: 'todo', label: 'Only not done', hint: 'Hide habits you already ticked today' },
];

export const TIMELINE_WIDGET_FILTERS: TaskWidgetFilterOption[] = [
  { id: 'all', label: 'All items', hint: 'Tasks, events, focus, habits and countdowns' },
  { id: 'task', label: 'Tasks', hint: 'Tasks with a time or due date' },
  { id: 'event', label: 'Events', hint: 'Countdown moments' },
  { id: 'focus', label: 'Focus sessions', hint: 'Finished focus sessions' },
  { id: 'countdown', label: 'Countdowns', hint: 'Moments that fall on this day' },
  { id: 'habit', label: 'Habits', hint: 'Habits scheduled today' },
];

export const MONEY_WIDGET_OPTIONS: TaskWidgetFilterOption[] = [
  { id: '1', label: 'Balance and free balance', hint: 'Free balance leaves out money saved for wishlist items' },
  { id: '0', label: 'Balance only', hint: 'Hide the free balance line' },
];

export const HEATMAP_WIDGET_OPTIONS: TaskWidgetFilterOption[] = [
  { id: '7', label: 'Last 7 days', hint: 'One week of habit squares' },
  { id: '30', label: 'Last 30 days', hint: 'A month of habit squares in five rows' },
];

export const DEFAULT_WIDGET_THEME: WidgetTheme = 'simple';
export const DEFAULT_WIDGET_DYE: WidgetDye = 'blue';
export const DEFAULT_WIDGET_TONE: WidgetTone = 'light';
export const DEFAULT_WIDGET_OPACITY = 100;
export const DEFAULT_WIDGET_FONT_SCALE = 1;
export const DEFAULT_WIDGET_DENSITY: WidgetDensity = 'comfortable';
export const DEFAULT_WIDGET_ACCENT_BAR = true;
export const DEFAULT_WIDGET_DETAILS = true;
export const DEFAULT_WIDGET_QUICK_ACTIONS = true;

export const getWidgetDye = (id?: string): WidgetDyeOption =>
  MINECRAFT_DYES.find((dye) => dye.id === id) ?? MINECRAFT_DYES.find((dye) => dye.id === DEFAULT_WIDGET_DYE)!;

/** Preset corner roundness (dp) for each theme. */
export const widgetThemeRadius = (theme?: WidgetTheme): number => {
  if (theme === 'brutalist') return 0;
  if (theme === 'minimalist') return 8;
  return 24;
};

export const widgetThemeFontScale = (theme?: WidgetTheme): number => {
  if (theme === 'brutalist') return 1.08;
  return 1;
};

export const clampWidgetNumber = (value: unknown, fallback: number, min: number, max: number): number => {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
};

export const resolveWidgetDark = (tone: WidgetTone | undefined, prefersDark: boolean): boolean =>
  tone === 'dark' || (tone === 'auto' && prefersDark);

/** Mirrors the colour logic in WidgetStyle.java so the settings preview matches the home screen. */
export function getWidgetPalette(
  theme: WidgetTheme | undefined,
  tone: WidgetTone | undefined,
  dyeId: string | undefined,
  prefersDark: boolean,
): WidgetPalette {
  const safeTheme = theme === 'minimalist' || theme === 'brutalist' ? theme : 'simple';
  const accent = getWidgetDye(dyeId).accent;
  const accentLum = (() => {
    const hex = accent.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  })();
  const onAccent = accentLum > 0.62 ? '#111111' : '#FFFFFF';
  const dark = resolveWidgetDark(tone, prefersDark);

  if (safeTheme === 'brutalist') {
    return {
      background: dark ? '#111111' : '#FFFFFF',
      text: dark ? '#FFFFFF' : '#111111',
      muted: dark ? '#C8C8C8' : '#444444',
      done: dark ? '#888888' : '#888888',
      surface: dark ? '#2A2A2A' : '#E8E8E8',
      border: dark ? '#FFFFFF' : '#111111',
      title: dark ? accent : accentLum > 0.72 ? '#111111' : accent,
      onAccent,
    };
  }
  if (safeTheme === 'minimalist') {
    return {
      background: dark ? '#0F1218' : '#FCFCFD',
      text: dark ? '#E8EBF2' : '#111827',
      muted: dark ? '#7E8799' : '#9AA1AE',
      done: dark ? '#4A5263' : '#C3C8D2',
      surface: dark ? '#1C2029' : '#EDEFF4',
      border: dark ? '#2A2F3C' : '#EDEFF4',
      title: dark ? '#E8EBF2' : '#111827',
      onAccent,
    };
  }
  return {
    background: dark ? '#151A24' : '#FFFFFF',
    text: dark ? '#F3F5FA' : '#1F2937',
    muted: dark ? '#9AA4B8' : '#6B7280',
    done: dark ? '#606A80' : '#9CA3AF',
    surface: dark ? '#232A38' : '#E5E7EB',
    border: dark ? '#2E3648' : '#E5E9F5',
    title: dark ? '#F3F5FA' : '#1F2937',
    onAccent,
  };
}
