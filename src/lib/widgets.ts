import type { WidgetDye, WidgetTheme } from '../types';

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

export const DEFAULT_WIDGET_THEME: WidgetTheme = 'simple';
export const DEFAULT_WIDGET_DYE: WidgetDye = 'blue';

export const getWidgetDye = (id?: string): WidgetDyeOption =>
  MINECRAFT_DYES.find((dye) => dye.id === id) ?? MINECRAFT_DYES.find((dye) => dye.id === DEFAULT_WIDGET_DYE)!;
