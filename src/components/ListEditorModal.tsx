import { useState } from 'react';
import { Check, Share2, Trash2, Volume2 } from 'lucide-react';
import type { NavTarget } from '../types';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { playSound, resolveReminderSound, SOUND_OPTIONS } from '../lib/sounds';
import { Avatar } from './Avatar';
import { LIST_BACKGROUNDS, LIST_COLORS, LIST_ICON_NAMES, ListGlyph } from './ListIcon';
import { Modal } from './Modal';

export function ListEditorModal({ listId, chore: choreDefault }: { listId?: string; chore?: boolean }) {
  const { data, addList, updateList, deleteList, notify } = useStore();
  const { openModal, closeModal, navigate, nav } = useUi();
  const existing = listId ? data.lists.find((l) => l.id === listId) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? 'Folder');
  const [emoji, setEmoji] = useState(() => {
    const startIcon = existing?.icon ?? 'Folder';
    return LIST_ICON_NAMES.includes(startIcon) ? '' : startIcon;
  });
  const [color, setColor] = useState(existing?.color ?? LIST_COLORS[0]);
  const [background, setBackground] = useState(existing?.background ?? 'ocean');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [members, setMembers] = useState<string[]>(existing?.members ?? [data.currentUserId]);
  const [reminderSound, setReminderSound] = useState(existing?.reminderSound ?? '');
  const [chore, setChore] = useState(existing?.chore ?? choreDefault ?? false);

  const isInbox = existing?.id === 'inbox';
  const canSave = name.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    const payload = { name: name.trim(), icon, color, background, description: description.trim(), members, reminderSound: reminderSound || undefined, chore: chore || undefined };
    if (existing) {
      updateList(existing.id, payload);
      notify('List updated', 'success');
    } else {
      const created = addList(payload);
      navigate({ kind: 'list', id: created.id });
    }
    closeModal();
  };

  const remove = () => {
    if (!existing || isInbox) return;
    if (!window.confirm(`Delete “${existing.name}”? Its tasks will move to Inbox.`)) return;
    deleteList(existing.id);
    if (nav.kind === 'list' && nav.id === existing.id) navigate({ kind: 'smart', id: 'today' });
    closeModal();
  };

  const toggleMember = (id: string) => {
    if (id === data.currentUserId) return;
    setMembers((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));
  };

  return (
    <Modal
      title={existing ? `Edit list` : 'New list'}
      onClose={closeModal}
      size="lg"
    >
      <div className="list-editor">
        <div className="list-editor-top">
          <div className={`list-preview bg-${background}`}>
            <span className="list-preview-icon" style={{ background: color }}><ListGlyph name={icon} size={22} /></span>
            <div>
              <strong>{name.trim() || 'List name'}</strong>
              <span>{description.trim() || 'A short description will appear here.'}</span>
            </div>
          </div>
          <div className="list-editor-fields">
            <label className="form-field">
              <span>Name</span>
              <input autoFocus className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Side project" maxLength={28} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
            </label>
            <label className="form-field">
              <span>Description <em>optional</em></span>
              <input className="field" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What belongs on this list?" maxLength={90} />
            </label>
          </div>
        </div>

        <div className="form-row-2">
          <div className="form-field">
            <span>Icon</span>
            <div className="icon-grid">
              {LIST_ICON_NAMES.map((nameIcon) => (
                <button key={nameIcon} type="button" className={`icon-pick ${icon === nameIcon ? 'is-active' : ''}`} onClick={() => { setIcon(nameIcon); setEmoji(''); }} aria-label={nameIcon} title={nameIcon}>
                  <ListGlyph name={nameIcon} size={17} />
                </button>
              ))}
            </div>
            <span className="form-label-gap">Or a custom emoji</span>
            <div className="emoji-pick-row">
              <input
                className="field emoji-pick-input"
                value={emoji}
                onChange={(e) => {
                  const next = e.target.value;
                  setEmoji(next);
                  if (next.trim()) setIcon(next.trim());
                }}
                placeholder="Type or paste an emoji, e.g. 🚀"
                aria-label="Custom emoji icon"
              />
              {emoji.trim() && <span className="emoji-pick-preview"><ListGlyph name={emoji.trim()} size={20} /></span>}
            </div>
          </div>
          <div className="form-field">
            <span>Colour</span>
            <div className="color-row">
              {LIST_COLORS.map((c) => (
                <button key={c} type="button" className={`color-swatch ${color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`}>
                  {color === c && <Check size={13} strokeWidth={3} />}
                </button>
              ))}
              <input type="color" className="dr-color-input" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Custom colour" title="Custom colour" />
            </div>
            <span className="form-label-gap">Background</span>
            <div className="bg-row">
              {LIST_BACKGROUNDS.map((bg) => (
                <button key={bg.id} type="button" className={`bg-pick bg-${bg.id} ${background === bg.id ? 'is-active' : ''}`} onClick={() => setBackground(bg.id)} title={bg.label}>
                  <span>{bg.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="form-field">
          <span>Reminder sound <em>played when a task on this list reminds you</em></span>
          <div className="sound-pick-row">
            <select className="field" value={reminderSound} onChange={(e) => setReminderSound(e.target.value)} aria-label="Reminder sound for this list">
              <option value="">Use my global reminder sound</option>
              {SOUND_OPTIONS.map((sound) => (
                <option key={sound.id} value={sound.id}>{sound.label}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => playSound(resolveReminderSound(reminderSound, data.settings.reminderSound))}
            >
              <Volume2 size={14} /> Test
            </button>
          </div>
        </div>

        <label className="chore-toggle">
          <input type="checkbox" checked={chore} onChange={(e) => setChore(e.target.checked)} />
          <span>
            <strong>Chore list</strong>
            <em>Chores are optional. Their completions and focus time stay out of statistics, but still show on the calendar timeline.</em>
          </span>
        </label>

        <div className="form-field">
          <span>Members <em>people who can see this list</em></span>
          <div className="member-picks">
            {data.collaborators.map((person) => {
              const active = members.includes(person.id);
              const locked = person.id === data.currentUserId;
              return (
                <button key={person.id} type="button" className={`member-pick ${active ? 'is-active' : ''}`} onClick={() => toggleMember(person.id)} disabled={locked} title={locked ? 'You are always on your own lists' : `Toggle ${person.name}`}>
                  <Avatar person={person} size={24} />
                  <span>{person.name.split(' ')[0]}{locked ? ' (you)' : ''}</span>
                  {active && <Check size={13} />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="modal-actions-row">
        <div className="modal-actions-left">
          {existing && !isInbox && (
            <button className="btn btn-danger-ghost" onClick={remove}><Trash2 size={15} /> Delete list</button>
          )}
          {existing && (
            <button className="btn btn-ghost" onClick={() => openModal({ type: 'share', listId: existing.id })}>
              <Share2 size={15} /> Share
            </button>
          )}
        </div>
        <div className="modal-actions-right">
          <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!canSave}>{existing ? 'Save changes' : 'Create list'}</button>
        </div>
      </div>
    </Modal>
  );
}
