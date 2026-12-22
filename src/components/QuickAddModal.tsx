import { useMemo, useState } from 'react';
import { CalendarClock, CornerDownLeft, Mic, Plus, Sparkles } from 'lucide-react';
import { dateKey, prettyDay, prettyTime } from '../lib/date';
import { formatMinLabel } from '../lib/layers';
import { parseTaskInput, parseTaskInputs } from '../lib/nlp';
import { checkMoveCommand, movePatch } from '../lib/quickAdd';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { captureVoice } from '../lib/voice';
import { Modal } from './Modal';

const EXAMPLES = [
  'Add finish the launch brief to Work list tomorrow 3pm high priority',
  'Remind me to pick up oat milk to Personal list Friday 6pm',
  'Add book dentist to Personal list every year on the 14th low priority',
];

export function QuickAddModal() {
  const { data, addTask, updateTask, notify } = useStore();
  const { modal, closeModal } = useUi();
  const defaults = modal?.type === 'quickAdd' ? modal.defaults : undefined;
  const [text, setText] = useState(defaults?.text ?? '');
  const [manualList, setManualList] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const parsed = useMemo(
    () => (text.trim() ? parseTaskInput(text, data.lists, new Date(), { commands: true }) : null),
    [text, data.lists],
  );
  const chosenListId = manualList ?? parsed?.listId ?? defaults?.listId ?? 'inbox';
  const activeList = data.lists.find((l) => l.id === chosenListId);

  const submit = () => {
    if (!text.trim()) return;
    const now = new Date();
    const move = checkMoveCommand(text, data, now);
    if (move) {
      if (move.status === 'missing') {
        notify(`No active task matches “${move.query}”.`, 'warning');
        return;
      }
      updateTask(move.task.id, movePatch(move.move));
      notify(`Moved “${move.task.title}” to ${move.move.dueDate ? prettyDay(move.move.dueDate) : 'a new date'}${move.move.dueTime ? `, ${prettyTime(move.move.dueTime)}` : ''}`, 'success');
      closeModal();
      return;
    }
    parseTaskInputs(text, data.lists, now, { commands: true }).forEach((p) => {
      addTask({
        title: p.title,
        listId: p.listId ?? chosenListId,
        dueDate: p.dueDate ?? defaults?.dueDate,
        dueTime: p.dueTime ?? defaults?.dueTime,
        priority: p.priority,
        tags: p.tags,
        repeat: p.repeat,
        repeatEvery: p.repeatEvery,
        durationMin: p.durationMin,
      });
    });
    closeModal();
  };

  const startVoice = async () => {
    if (listening) return;
    setListening(true);
    const result = await captureVoice();
    setListening(false);
    if (result.text) {
      setText((prev) => `${prev}${prev ? ' ' : ''}${result.text}`);
      setManualList(null);
    } else if (result.error) {
      notify(result.error, 'warning');
    }
  };

  return (
    <Modal
      title="Add a task"
      onClose={closeModal}
      size="md"
      className="quickadd-modal"
    >
      <div className="quickadd-input-wrap">
        <Sparkles size={19} className="quickadd-spark" />
        <input
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setManualList(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
          placeholder="Add a task, or tap the mic and speak"
          aria-label="Task description"
        />
        <button className={`composer-mic ${listening ? 'is-listening' : ''}`} onClick={startVoice} title="Use voice input" aria-label="Use voice input">
          <Mic size={17} />
        </button>
      </div>

      {!text.trim() && (
        <div className="quickadd-help">
          <div className="quickadd-example">
            <span>Say or tap</span>
            {EXAMPLES.map((example) => (
              <button key={example} onClick={() => { setText(example); setManualList(null); }}>
                {example}
              </button>
            ))}
          </div>
          <div className="quickadd-legend">
            <span><b>to Work list</b> pick a list</span>
            <span><b>tomorrow 3pm</b> date and time</span>
            <span><b>high priority</b></span>
            <span><b>tag errands</b> add a tag</span>
            <span><b>for 30m</b> duration</span>
            <span><b>from 1pm to 7pm</b> start and end time</span>
            <span><b>every week</b> repeat</span>
          </div>
        </div>
      )}

      {parsed && (
        <div className="quickadd-preview">
          <span className="preview-label">Tempo heard</span>
          <div className="preview-title">{parsed.title || <em>Give your task a name</em>}</div>
          <div className="preview-chips">
            <span className="parse-chip parse-chip-list" style={{ color: activeList?.color }}>
              <span className="parse-dot" style={{ background: activeList?.color }} /> {activeList?.name ?? 'Inbox'}
            </span>
            {(parsed.dueDate || defaults?.dueDate) && (
              <span className="parse-chip">
                <CalendarClock size={12} /> {prettyDay((parsed.dueDate ?? defaults?.dueDate)!)}{(parsed.dueTime ?? defaults?.dueTime) ? `, ${prettyTime((parsed.dueTime ?? defaults?.dueTime)! )}` : ''}
              </span>
            )}
            {parsed.priority !== 'none' && <span className={`parse-chip prio-${parsed.priority}`}>Priority: {parsed.priority}</span>}
            {parsed.repeat !== 'none' && <span className="parse-chip">Repeats: {parsed.repeatEvery ? `every ${parsed.repeatEvery} ${parsed.repeat === 'daily' ? 'days' : parsed.repeat === 'weekly' ? 'weeks' : parsed.repeat === 'monthly' ? 'months' : 'years'}` : parsed.repeat}</span>}
            {parsed.durationMin !== undefined && <span className="parse-chip">{formatMinLabel(parsed.durationMin)}</span>}
            {parsed.tags.map((tag) => <span key={tag} className="parse-chip">#{tag}</span>)}
          </div>
        </div>
      )}

      <div className="quickadd-options">
        <label className="quickadd-list-select">
          <span>List</span>
          <select className="field" value={chosenListId} onChange={(e) => setManualList(e.target.value)}>
            {data.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </label>
        {defaults?.dueDate && !parsed?.dueDate && (
          <span className="quickadd-default-due"><CalendarClock size={13} /> Due {defaults.dueDate === dateKey() ? 'today' : prettyDay(defaults.dueDate)} by default</span>
        )}
      </div>

      <div className="quickadd-foot">
        <span className="quickadd-kbd"><kbd><CornerDownLeft size={12} /></kbd> to add</span>
        <div className="quickadd-buttons">
          <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
          <button className="btn btn-primary" onClick={submit} disabled={!text.trim()}>
            <Plus size={16} /> Add task
          </button>
        </div>
      </div>
    </Modal>
  );
}
