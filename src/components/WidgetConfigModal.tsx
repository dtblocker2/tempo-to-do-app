import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import {
  configureCountdownWidget,
  configureTaskListWidget,
  configureWidgetOption,
  getWidgetConfig,
  isNative,
  saveWidgetSnapshot,
  type WidgetConfigValues,
} from '../lib/android';
import { countdownLabel, nextCountdownTarget } from '../lib/countdown';
import { dateKey, parseKey, prettyTime } from '../lib/date';
import { isGoal } from '../lib/habits';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import {
  HABIT_WIDGET_FILTERS,
  HEATMAP_WIDGET_OPTIONS,
  MONEY_WIDGET_OPTIONS,
  TASK_WIDGET_BUILTIN_FILTERS,
  TIMELINE_WIDGET_FILTERS,
} from '../lib/widgets';
import type { WidgetConfigKind } from '../types';
import { Modal } from './Modal';

function ConfigItem({
  active,
  color,
  title,
  hint,
  onClick,
}: {
  active: boolean;
  color: string;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button className={`widget-config-item ${active ? 'is-active' : ''}`} onClick={onClick}>
      <span className="widget-config-dot" style={{ background: color }} />
      <span className="widget-config-text">
        <strong>{title}</strong>
        <em>{hint}</em>
      </span>
      {active && <Check className="widget-config-check" size={16} strokeWidth={3} />}
    </button>
  );
}

function CountdownConfig({ widgetId, config }: { widgetId: number; config: WidgetConfigValues }) {
  const { data, notify } = useStore();
  const { closeModal, openModal } = useUi();
  const now = new Date();
  const today = dateKey(now);

  const choose = async (countdownId: string, title: string) => {
    if (!isNative()) {
      notify('Home-screen widgets are available in the Android app.', 'warning');
      return;
    }
    await saveWidgetSnapshot(data);
    const ok = await configureCountdownWidget(widgetId, countdownId);
    if (!ok) {
      notify('Could not update the widget.', 'warning');
      return;
    }
    notify(`Widget now follows “${title}”`, 'success');
    closeModal();
  };

  return (
    <Modal title="Select countdown to follow" onClose={closeModal} size="md">
      {data.countdowns.length === 0 ? (
        <div className="widget-config-empty">
          <button className="btn btn-primary" onClick={() => openModal({ type: 'event' })}><Plus size={16} /> New countdown</button>
        </div>
      ) : (
        <div className="widget-config-list">
          {data.countdowns.map((event) => {
            const label = countdownLabel(event, now);
            const info = nextCountdownTarget(event, now);
            const date = parseKey(info.dateKey);
            return (
              <ConfigItem
                key={event.id}
                active={config.countdownId === event.id}
                color={event.color}
                title={event.title}
                hint={`${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}${event.time ? ` · ${prettyTime(event.time)}` : ''}${info.dateKey === today && !event.time ? ' · Today' : ''} · ${label.big} ${label.small}`}
                onClick={() => void choose(event.id, event.title)}
              />
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function TaskListConfig({ widgetId, config }: { widgetId: number; config: WidgetConfigValues }) {
  const { data, notify } = useStore();
  const { closeModal } = useUi();
  const current = config.taskFilter || 'all';

  const choose = async (filterId: string, label: string) => {
    if (!isNative()) {
      notify('Home-screen widgets are available in the Android app.', 'warning');
      return;
    }
    await saveWidgetSnapshot(data);
    const ok = await configureTaskListWidget(widgetId, filterId);
    if (!ok) {
      notify('Could not update the widget.', 'warning');
      return;
    }
    notify(`Widget now shows “${label}”`, 'success');
    closeModal();
  };

  return (
    <Modal title="Choose list or filter for this widget" onClose={closeModal} size="md">
      <div className="widget-config-list">
        <div className="widget-config-section">Filters</div>
        {TASK_WIDGET_BUILTIN_FILTERS.map((filter) => (
          <ConfigItem
            key={filter.id}
            active={current === filter.id}
            color="var(--accent)"
            title={filter.label}
            hint={filter.hint}
            onClick={() => void choose(filter.id, filter.label)}
          />
        ))}

        {data.lists.length > 0 && <div className="widget-config-section">Lists</div>}
        {data.lists.map((list) => (
          <ConfigItem
            key={list.id}
            active={current === `list:${list.id}`}
            color={list.color || '#4f6ef7'}
            title={list.name}
            hint="Only tasks in this list"
            onClick={() => void choose(`list:${list.id}`, list.name)}
          />
        ))}

        {data.filters.length > 0 && <div className="widget-config-section">Smart filters</div>}
        {data.filters.map((filter) => (
          <ConfigItem
            key={filter.id}
            active={current === `filter:${filter.id}`}
            color="var(--accent)"
            title={filter.name}
            hint="Your saved smart filter"
            onClick={() => void choose(`filter:${filter.id}`, filter.name)}
          />
        ))}
      </div>
    </Modal>
  );
}

interface OptionChoice {
  id: string;
  label: string;
  hint: string;
  color?: string;
}

function OptionConfig({
  widgetId,
  config,
  title,
  configKey,
  fallback,
  options,
  successLabel,
}: {
  widgetId: number;
  config: WidgetConfigValues;
  title: string;
  configKey: string;
  fallback: string;
  options: OptionChoice[];
  successLabel: (label: string) => string;
}) {
  const { data, notify } = useStore();
  const { closeModal } = useUi();
  const current = config[configKey as keyof WidgetConfigValues] || fallback;

  const choose = async (value: string, label: string) => {
    if (!isNative()) {
      notify('Home-screen widgets are available in the Android app.', 'warning');
      return;
    }
    await saveWidgetSnapshot(data);
    const ok = await configureWidgetOption(widgetId, configKey, value);
    if (!ok) {
      notify('Could not update the widget.', 'warning');
      return;
    }
    notify(successLabel(label), 'success');
    closeModal();
  };

  return (
    <Modal title={title} onClose={closeModal} size="md">
      <div className="widget-config-list">
        {options.map((option) => (
          <ConfigItem
            key={option.id}
            active={current === option.id}
            color={option.color ?? 'var(--accent)'}
            title={option.label}
            hint={option.hint}
            onClick={() => void choose(option.id, option.label)}
          />
        ))}
      </div>
    </Modal>
  );
}

function OptionPicker({
  widgetId,
  config,
  kind,
}: {
  widgetId: number;
  config: WidgetConfigValues;
  kind: Exclude<WidgetConfigKind, 'countdown' | 'taskList'>;
}) {
  const { data } = useStore();
  if (kind === 'habitList') {
    return (
      <OptionConfig
        widgetId={widgetId}
        config={config}
        title="Choose habits for this widget"
        configKey="habitFilter"
        fallback="all"
        options={HABIT_WIDGET_FILTERS.map((o) => ({ id: o.id, label: o.label, hint: o.hint }))}
        successLabel={(label) => `Widget now shows “${label}”`}
      />
    );
  }
  if (kind === 'timelineList') {
    return (
      <OptionConfig
        widgetId={widgetId}
        config={config}
        title="Choose what this timeline shows"
        configKey="timelineFilter"
        fallback="all"
        options={TIMELINE_WIDGET_FILTERS.map((o) => ({ id: o.id, label: o.label, hint: o.hint }))}
        successLabel={(label) => `Timeline now shows “${label}”`}
      />
    );
  }
  if (kind === 'goalList') {
    const goals = data.habits.filter((h) => isGoal(h));
    return (
      <OptionConfig
        widgetId={widgetId}
        config={config}
        title="Choose a goal for this widget"
        configKey="goalId"
        fallback="all"
        options={[
          { id: 'all', label: 'All goals', hint: 'Show every goal' },
          ...goals.map((g) => ({ id: g.id, label: g.name, hint: 'Only this goal', color: g.color || '#4f6ef7' })),
        ]}
        successLabel={(label) => `Widget now shows “${label}”`}
      />
    );
  }
  if (kind === 'moneyList') {
    return (
      <OptionConfig
        widgetId={widgetId}
        config={config}
        title="Choose what this money widget shows"
        configKey="moneyShowFree"
        fallback="1"
        options={MONEY_WIDGET_OPTIONS.map((o) => ({ id: o.id, label: o.label, hint: o.hint }))}
        successLabel={(label) => `Money widget: ${label}`}
      />
    );
  }
  return (
    <OptionConfig
      widgetId={widgetId}
      config={config}
      title="Choose the heatmap length"
      configKey="heatmapDays"
      fallback="7"
      options={HEATMAP_WIDGET_OPTIONS.map((o) => ({ id: o.id, label: o.label, hint: o.hint }))}
      successLabel={(label) => `Heatmap now shows ${label.toLowerCase()}`}
    />
  );
}

export function WidgetConfigModal({
  widgetId,
  kind = 'countdown',
}: {
  widgetId: number;
  kind?: WidgetConfigKind;
}) {
  const [config, setConfig] = useState<WidgetConfigValues>({});

  useEffect(() => {
    let alive = true;
    void getWidgetConfig(widgetId).then((value) => {
      if (alive) setConfig(value);
    });
    return () => {
      alive = false;
    };
  }, [widgetId]);

  if (kind === 'taskList') return <TaskListConfig widgetId={widgetId} config={config} />;
  if (kind === 'countdown') return <CountdownConfig widgetId={widgetId} config={config} />;
  return <OptionPicker widgetId={widgetId} config={config} kind={kind} />;
}
