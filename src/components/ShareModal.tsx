import { useState } from 'react';
import { Crown, Info, UserPlus, X } from 'lucide-react';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { Avatar } from './Avatar';
import { Modal } from './Modal';

export function ShareModal({ listId }: { listId: string }) {
  const { data, updateList, addCollaborator, notify } = useStore();
  const { closeModal } = useUi();
  const list = data.lists.find((l) => l.id === listId);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  if (!list) return null;
  const members = list.members.map((id) => data.collaborators.find((c) => c.id === id)).filter(Boolean);
  const others = data.collaborators.filter((c) => !list.members.includes(c.id));

  const addPerson = (personId: string) => {
    updateList(list.id, { members: [...list.members, personId] });
    const person = data.collaborators.find((c) => c.id === personId);
    if (person) notify(`${person.name} added to ${list.name}`, 'success');
  };

  const removePerson = (personId: string) => {
    if (personId === data.currentUserId) return;
    updateList(list.id, { members: list.members.filter((id) => id !== personId) });
  };

  const addNew = () => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName) {
      notify('Add a name for your teammate.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notify('Add a valid email address.', 'warning');
      return;
    }
    const existing = data.collaborators.find((c) => c.email.toLowerCase() === cleanEmail);
    if (existing) {
      if (!list.members.includes(existing.id)) addPerson(existing.id);
      else notify(`${existing.name} is already on this list.`);
    } else {
      const created = addCollaborator({ name: cleanName, email: cleanEmail });
      updateList(list.id, { members: [...list.members, created.id] });
      notify(`${created.name} added to ${list.name}`, 'success');
    }
    setName('');
    setEmail('');
  };

  return (
    <Modal
      title={`Share “${list.name}”`}
      onClose={closeModal}
      size="md"
    >
      <div className="share-body">
        <div className="share-info">
          <Info size={15} />
        </div>

        <div className="share-section">
          <h3>People with access <span>{members.length}</span></h3>
          <div className="share-members">
            {members.map((person) => {
              if (!person) return null;
              const isOwner = person.id === data.currentUserId;
              return (
                <div key={person.id} className="share-member">
                  <Avatar person={person} size={34} />
                  <div>
                    <strong>{person.name}{isOwner ? ' (you)' : ''}</strong>
                    <span>{person.email}</span>
                  </div>
                  {isOwner ? (
                    <span className="share-owner"><Crown size={12} /> Owner</span>
                  ) : (
                    <button className="icon-btn" onClick={() => removePerson(person.id)} title={`Remove ${person.name} from this list`} aria-label={`Remove ${person.name}`}>
                      <X size={15} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {others.length > 0 && (
          <div className="share-section">
            <h3>Workspace teammates</h3>
            <div className="share-quick">
              {others.map((person) => (
                <button key={person.id} className="assignee-chip" onClick={() => addPerson(person.id)}>
                  <Avatar person={person} size={22} />
                  <span>{person.name}</span>
                  <UserPlus size={13} />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="share-section">
          <h3>Invite someone new</h3>
          <div className="share-form">
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Teammate name" maxLength={36} />
            <input className="field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" aria-label="Teammate email" type="email" onKeyDown={(e) => { if (e.key === 'Enter') addNew(); }} />
            <button className="btn btn-primary" onClick={addNew}><UserPlus size={15} /> Add</button>
          </div>
        </div>
      </div>

      <div className="modal-actions-row">
        <div className="modal-actions-left" />
        <div className="modal-actions-right">
          <button className="btn btn-primary" onClick={closeModal}>Done</button>
        </div>
      </div>
    </Modal>
  );
}
