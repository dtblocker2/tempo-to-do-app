import type { DiaryFont } from '../types';

export const DIARY_FONT_CSS: Record<DiaryFont, string> = {
  sans: "'Manrope Variable', 'Manrope', system-ui, sans-serif",
  serif: "'Fraunces Variable', 'Fraunces', Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, 'SFMono-Regular', Consolas, monospace",
  hand: "'Segoe Script', 'Bradley Hand', 'Comic Sans MS', cursive",
};

export const DIARY_FONT_LABEL: Record<DiaryFont, string> = {
  sans: 'Sans',
  serif: 'Serif',
  mono: 'Mono',
  hand: 'Handwritten',
};

/**
 * Turn a font name used in the diary font token into a CSS font-family.
 * Built-in names (sans, serif, mono, hand) map to the diary fonts. An imported
 * font family (tempo-font-…) or any system font name is used as given.
 */
export function diaryFontFamily(value: string): string {
  const key = value.trim().toLowerCase();
  if (key in DIARY_FONT_CSS) return DIARY_FONT_CSS[key as DiaryFont];
  if (key === 'handwritten') return DIARY_FONT_CSS.hand;
  if (key === 'sans-serif' || key === 'arial' || key === 'helvetica') return 'Arial, Helvetica, sans-serif';
  if (key === 'times' || key === 'times new roman') return "'Times New Roman', Times, serif";
  if (key === 'courier' || key === 'courier new') return "'Courier New', Courier, monospace";
  if (key === 'georgia') return 'Georgia, serif';
  if (key === 'verdana') return 'Verdana, sans-serif';
  if (value.startsWith('tempo-font-')) return `'${value}', sans-serif`;
  return `'${value.replace(/['"]/g, '')}', sans-serif`;
}

/** Text shown in the diary format menu for the font token. */
export function diaryFontTokenValue(customFont?: string, font: DiaryFont = 'serif'): string {
  if (customFont) return customFont;
  return font;
}
