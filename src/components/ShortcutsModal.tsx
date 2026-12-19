import { Command } from 'lucide-react';
import { useUi } from '../lib/ui';
import { Modal } from './Modal';

const GROUPS: { title: string; items: { keys: string[]; label: string }[] }[] = [
  {
    title: 'Everywhere',
    items: [
      { keys: ['⌘', 'K'], label: 'Open the command palette' },
      { keys: ['Ctrl', 'K'], label: 'Same on Windows and Linux' },
      { keys: ['N'], label: 'Add a task from anywhere' },
      { keys: ['?'], label: 'Show this shortcut sheet' },
      { keys: ['Esc'], label: 'Close a dialog or task detail' },
    ],
  },
  {
    title: 'Jump to',
    items: [
      { keys: ['T'], label: 'Today' },
      { keys: ['C'], label: 'Calendar' },
      { keys: ['F'], label: 'Focus timer' },
      { keys: ['H'], label: 'Habits' },
      { keys: ['M'], label: 'Kanban tasker' },
      { keys: ['A'], label: 'Attendance' },
      { keys: ['B'], label: 'Money tracker' },
      { keys: ['D'], label: 'Countdowns' },
      { keys: ['E'], label: 'Diary' },
      { keys: ['L'], label: 'Borrowed & lent' },
      { keys: ['S'], label: 'Statistics' },
    ],
  },
  {
    title: 'While adding a task',
    items: [
      { keys: ['Enter'], label: 'Save the task or subtask' },
      { keys: ['Esc'], label: 'Clear or close the composer' },
      { keys: ['#tag'], label: 'Add a tag' },
      { keys: ['!high'], label: 'Set priority (high, medium, low)' },
      { keys: ['@Work'], label: 'Send it to a list' },
      { keys: ['tomorrow 3pm'], label: 'Set a date and time in plain words' },
      { keys: ['for 45m'], label: 'Add an estimate' },
      { keys: ['every week'], label: 'Make it repeat' },
    ],
  },
];

export function ShortcutsModal() {
  const { closeModal } = useUi();
  return (
    <Modal
      title="Keyboard shortcuts"
      onClose={closeModal}
      size="md"
    >
      <div className="shortcuts-body">
        {GROUPS.map((group) => (
          <section key={group.title} className="shortcut-group">
            <h3>{group.title}</h3>
            <div className="shortcut-rows">
              {group.items.map((item) => (
                <div key={item.label} className="shortcut-row">
                  <span>{item.label}</span>
                  <span className="shortcut-keys">
                    {item.keys.map((k) => (
                      /^[\u2318\u21b5]|^Ctrl$|^Esc$|^Enter$|^[A-Z?]$/.test(k) ? <kbd key={k}>{k}</kbd> : <kbd key={k} className="kbd-text">{k}</kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ))}
        <p className="shortcut-foot"><Command size={13} /> Shortcuts pause while you are typing in an input.</p>
      </div>
      <div className="modal-actions-row">
        <div className="modal-actions-left" />
        <div className="modal-actions-right"><button className="btn btn-primary" onClick={closeModal}>Got it</button></div>
      </div>
    </Modal>
  );
}
