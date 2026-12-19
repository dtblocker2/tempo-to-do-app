import { Plus } from 'lucide-react';
import { configureCountdownWidget, isNative, saveWidgetSnapshot } from '../lib/android';
import { countdownLabel, nextCountdownTarget } from '../lib/countdown';
import { dateKey, parseKey, prettyTime } from '../lib/date';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { Modal } from './Modal';

export function WidgetConfigModal({ widgetId }: { widgetId: number }) {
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
              <button
                key={event.id}
                className="widget-config-item"
                onClick={() => void choose(event.id, event.title)}
              >
                <span className="widget-config-dot" style={{ background: event.color }} />
                <span className="widget-config-text">
                  <strong>{event.title}</strong>
                  <em>
                    {date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    {event.time ? ` · ${prettyTime(event.time)}` : ''}
                    {info.dateKey === today && !event.time ? ' · Today' : ''}
                  </em>
                </span>
                <span className="widget-config-status" style={{ color: label.past ? 'var(--text-3)' : event.color }}>
                  {label.big} {label.small}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
