import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { Settings, WidgetDensity, WidgetTheme, WidgetTone } from '../types';
import {
  clampWidgetNumber,
  getWidgetDye,
  getWidgetPalette,
  MINECRAFT_DYES,
  WIDGET_DENSITIES,
  WIDGET_FONT_SIZES,
  WIDGET_THEMES,
  WIDGET_TONES,
  widgetThemeFontScale,
  widgetThemeRadius,
} from '../lib/widgets';

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <label className="switch-wrap">
      <input type="checkbox" className="switch-input" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="switch-ui" />
    </label>
  );
}

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function isLight(hex: string): boolean {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

export function WidgetSettings({
  settings,
  updateSettings,
}: {
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
}) {
  const [prefersDark, setPrefersDark] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setPrefersDark(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  const theme: WidgetTheme = settings.widgetTheme ?? 'simple';
  const tone: WidgetTone = settings.widgetTone ?? 'light';
  const density: WidgetDensity = settings.widgetDensity ?? 'comfortable';
  const opacity = clampWidgetNumber(settings.widgetOpacity, 100, 0, 100);
  const radius = clampWidgetNumber(settings.widgetRadius, widgetThemeRadius(theme), 0, 32);
  const fontScale = clampWidgetNumber(settings.widgetFontScale, widgetThemeFontScale(theme), 0.75, 1.4);
  const accentBar = settings.widgetAccentBar ?? true;
  const details = settings.widgetDetails ?? true;
  const quickActions = settings.widgetQuickActions ?? true;
  const dye = getWidgetDye(settings.widgetDye);
  const palette = getWidgetPalette(theme, tone, settings.widgetDye, prefersDark);
  const borderWidth = theme === 'brutalist' ? 3 : 1;
  const previewRows = density === 'compact' ? 4 : density === 'roomy' ? 2 : 3;
  const rowPad = density === 'compact' ? 2 : density === 'roomy' ? 8 : 4;
  const sampleTasks = [
    { title: 'Finish the lab report', time: '10:30 AM' },
    { title: 'Gym with Sam', time: '5:00 PM' },
    { title: 'Read one chapter', time: '8:00 PM' },
    { title: 'Plan tomorrow', time: '9:00 PM' },
  ];

  const pickTheme = (id: WidgetTheme) => {
    updateSettings({
      widgetTheme: id,
      widgetRadius: widgetThemeRadius(id),
      widgetFontScale: widgetThemeFontScale(id),
    });
  };

  const activeFont = WIDGET_FONT_SIZES.reduce((best, option) =>
    Math.abs(option.scale - fontScale) < Math.abs(best.scale - fontScale) ? option : best,
  );

  return (
    <div className="settings-section widget-studio">
      <div className="widget-studio-grid">
        <div className="widget-studio-preview">
          <div className="widget-studio-stage">
            <div
              className="widget-preview-card"
              style={{
                background: rgba(palette.background, opacity / 100),
                border: `${borderWidth}px solid ${palette.border}`,
                borderRadius: radius,
                color: palette.text,
                ['--wp-scale' as string]: fontScale,
              }}
            >
              {accentBar && <div className="wp-accent" style={{ background: dye.accent }} />}
              <div className="wp-head">
                <div>
                  <strong style={{ color: palette.title, fontSize: `calc(15px * ${fontScale})` }}>Today</strong>
                  {details && <span style={{ color: palette.muted, fontSize: `calc(11px * ${fontScale})` }}>Wed, 10 Jun</span>}
                </div>
                {quickActions && (
                  <div className="wp-actions">
                    <span style={{ background: dye.accent, color: palette.onAccent }}>Focus</span>
                    <span style={{ background: dye.accent, color: palette.onAccent }}>+ Add</span>
                  </div>
                )}
              </div>
              <div className="wp-rows">
                {sampleTasks.slice(0, previewRows).map((task, index) => (
                  <div className="wp-row" key={task.title} style={{ paddingTop: rowPad, paddingBottom: rowPad }}>
                    <i className="wp-check" style={{ color: dye.accent }}>○</i>
                    <span
                      className="wp-title"
                      style={{
                        color: palette.text,
                        fontSize: `calc(13px * ${fontScale})`,
                        whiteSpace: density === 'roomy' ? 'normal' : 'nowrap',
                      }}
                    >
                      {task.title}
                    </span>
                    {details && (
                      <em style={{ color: palette.muted, fontSize: `calc(10px * ${fontScale})` }}>
                        {index === 0 ? 'Overdue' : task.time}
                      </em>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <p className="widget-studio-caption">Live preview. Real widgets use the same style on your home screen.</p>
          </div>
        </div>

        <div className="widget-studio-controls">
          <div className="settings-section-head">
            <h3>Widget style</h3>
          </div>
          <p className="settings-hint">Pick a style for every Tempo widget: tasks, habits, countdown, timeline, money, goals and heatmap. Each Task list widget can also use its own list or filter: tap Change on the widget to pick one.</p>
          <div className="widget-theme-row">
            {WIDGET_THEMES.map((themeOption) => {
              const active = theme === themeOption.id;
              return (
                <button
                  key={themeOption.id}
                  className={`widget-theme-card widget-theme-${themeOption.id} ${active ? 'is-active' : ''}`}
                  onClick={() => pickTheme(themeOption.id)}
                >
                  <span className="widget-theme-preview" style={{ ['--dye' as string]: dye.accent }}>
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
            <h3>Tone</h3>
          </div>
          <div className="widget-segment-row">
            {WIDGET_TONES.map((option) => {
              const active = tone === option.id;
              return (
                <button
                  key={option.id}
                  className={`widget-segment ${active ? 'is-active' : ''}`}
                  onClick={() => updateSettings({ widgetTone: option.id })}
                  title={option.hint}
                >
                  <strong>{option.label}</strong>
                  <em>{option.hint}</em>
                </button>
              );
            })}
          </div>

          <div className="settings-subhead">
            <h3>Accent colour</h3>
          </div>
          <div className="dye-grid">
            {MINECRAFT_DYES.map((item) => {
              const active = settings.widgetDye === item.id;
              return (
                <button
                  key={item.id}
                  className={`dye-pick ${active ? 'is-active' : ''}`}
                  onClick={() => updateSettings({ widgetDye: item.id })}
                  title={item.label}
                >
                  <span style={{ background: item.accent }}>{active && <Check size={14} strokeWidth={3} style={{ color: isLight(item.accent) ? '#111111' : '#ffffff' }} />}</span>
                  <em>{item.label.replace(' dye', '')}</em>
                </button>
              );
            })}
          </div>

          <div className="settings-subhead">
            <h3>Shape and background</h3>
          </div>
          <div className="widget-slider-row">
            <div className="widget-slider-head">
              <strong>Background opacity</strong>
              <em>{opacity}%{opacity === 0 ? ' · clear' : opacity === 100 ? ' · solid' : ''}</em>
            </div>
            <input
              type="range"
              className="widget-range"
              min={0}
              max={100}
              step={5}
              value={opacity}
              onChange={(e) => updateSettings({ widgetOpacity: Number(e.target.value) })}
              aria-label="Widget background opacity"
            />
            <div className="widget-slider-hint"><span>Clear</span><span>Solid</span></div>
          </div>
          <div className="widget-slider-row">
            <div className="widget-slider-head">
              <strong>Corner roundness</strong>
              <em>{radius} dp</em>
            </div>
            <input
              type="range"
              className="widget-range"
              min={0}
              max={32}
              step={2}
              value={radius}
              onChange={(e) => updateSettings({ widgetRadius: Number(e.target.value) })}
              aria-label="Widget corner roundness"
            />
            <div className="widget-slider-hint"><span>Square</span><span>Round</span></div>
          </div>

          <div className="settings-subhead">
            <h3>Text size</h3>
          </div>
          <div className="widget-pill-row">
            {WIDGET_FONT_SIZES.map((option) => (
              <button
                key={option.id}
                className={`widget-pill ${activeFont.id === option.id ? 'is-active' : ''}`}
                onClick={() => updateSettings({ widgetFontScale: option.scale })}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="settings-subhead">
            <h3>Row spacing</h3>
          </div>
          <div className="widget-segment-row">
            {WIDGET_DENSITIES.map((option) => (
              <button
                key={option.id}
                className={`widget-segment ${density === option.id ? 'is-active' : ''}`}
                onClick={() => updateSettings({ widgetDensity: option.id })}
                title={option.hint}
              >
                <strong>{option.label}</strong>
                <em>{option.hint}</em>
              </button>
            ))}
          </div>

          <div className="settings-subhead">
            <h3>Extras</h3>
          </div>
          <div className="settings-rows">
            <div className="settings-row">
              <div><strong>Colour bar at the top</strong><em className="settings-row-hint">A thin accent line in your chosen dye colour.</em></div>
              <Switch checked={accentBar} onChange={(v) => updateSettings({ widgetAccentBar: v })} label="Colour bar at the top" />
            </div>
            <div className="settings-row">
              <div><strong>Show details</strong><em className="settings-row-hint">Dates, times, habit progress and goal counts.</em></div>
              <Switch checked={details} onChange={(v) => updateSettings({ widgetDetails: v })} label="Show details" />
            </div>
            <div className="settings-row">
              <div><strong>Quick action buttons</strong><em className="settings-row-hint">Focus and Add buttons in the Today widget.</em></div>
              <Switch checked={quickActions} onChange={(v) => updateSettings({ widgetQuickActions: v })} label="Quick action buttons" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
