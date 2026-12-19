import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import type { FilterDue, FilterStatus, Priority } from '../types';
import { useStore } from '../lib/store';
import { useUi } from '../lib/ui';
import { Modal } from './Modal';

const PRIORITIES: (Priority | 'any')[] = ['any', 'high', 'medium', 'low', 'none'];
const DUES: { value: FilterDue; label: string }[] = [
  { value: 'any', label: 'Any date' },
  { value: 'today', label: 'Due today or overdue' },
  { value: 'week', label: 'Due in the next 7 days' },
  { value: 'overdue', label: 'Overdue only' },
  { value: 'no-date', label: 'No date' },
];
const STATUSES: { value: FilterStatus; label: string }[] = [
  { value: 'active', label: 'Open tasks' },
  { value: 'completed', label: 'Completed tasks' },
  { value: 'all', label: 'All tasks' },
];

export function FilterEditorModal({ filterId }: { filterId?: string }) {
  const { data, addFilter, updateFilter, deleteFilter } = useStore();
  const { closeModal, navigate, nav } = useUi();
  const existing = filterId ? data.filters.find((f) => f.id === filterId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [priority, setPriority] = useState<Priority | 'any'>(existing?.priority ?? 'any');
  const [tags, setTags] = useState<string[]>(existing?.tags ?? []);
  const [listIds, setListIds] = useState<string[]>(existing?.listIds ?? []);
  const [due, setDue] = useState<FilterDue>(existing?.due ?? 'any');
  const [status, setStatus] = useState<FilterStatus>(existing?.status ?? 'active');

  const allTags = Array.from(new Set(data.tasks.flatMap((t) => t.tags))).sort();
  const canSave = name.trim().length > 0;

  const toggle = (values: string[], id: string, set: (v: string[]) => void) => {
    set(values.includes(id) ? values.filter((x) => x !== id) : [...values, id]);
  };

  const save = () => {
    if (!canSave) return;
    const payload = { name: name.trim(), priority, tags, listIds, due, status };
    if (existing) {
      updateFilter(existing.id, payload);
    } else {
      const created = addFilter(payload);
      navigate({ kind: 'filter', id: created.id });
    }
    closeModal();
  };

  const remove = () => {
    if (!existing) return;
    if (!window.confirm(`Delete the “${existing.name}” filter? Your tasks will not be touched.`)) return;
    deleteFilter(existing.id);
    if (nav.kind === 'filter' && nav.id === existing.id) navigate({ kind: 'smart', id: 'today' });
    closeModal();
  };

  return (
    <Modal
      title={existing ? 'Edit filter' : 'New smart filter'}
      onClose={closeModal}
      size="md"
    >
      <div className="filter-editor">
        <label className="form-field">
          <span>Filter name</span>
          <input autoFocus className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend deep work" maxLength={30} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
        </label>

        <div className="form-row-2">
          <label className="form-field">
            <span>Priority</span>
            <select className="field" value={priority} onChange={(e) => setPriority(e.target.value as Priority | 'any')}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p === 'any' ? 'Any priority' : p[0].toUpperCase() + p.slice(1)}</option>)}
            </select>
          </label>
          <label className="form-field">
            <span>Due date</span>
            <select className="field" value={due} onChange={(e) => setDue(e.target.value as FilterDue)}>
              {DUES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </label>
        </div>

        <label className="form-field">
          <span>Status</span>
          <div className="segmented segmented-wide">
            {STATUSES.map((s) => (
              <button key={s.value} type="button" className={status === s.value ? 'is-active' : ''} onClick={() => setStatus(s.value)}>{s.label}</button>
            ))}
          </div>
        </label>

        <div className="form-field">
          <span>Lists <em>leave empty for all lists</em></span>
          <div className="chip-picks">
            {data.lists.map((list) => (
              <button key={list.id} type="button" className={`pick-chip ${listIds.includes(list.id) ? 'is-active' : ''}`} onClick={() => toggle(listIds, list.id, setListIds)}>
                <span className="parse-dot" style={{ background: list.color }} />
                {list.name}
                {listIds.includes(list.id) && <Check size={12} />}
              </button>
            ))}
          </div>
        </div>

        <div className="form-field">
          <span>Tags <em>match any selected tag</em></span>
          {allTags.length > 0 && (
            <div className="chip-picks">
              {allTags.map((tag) => (
                <button key={tag} type="button" className={`pick-chip ${tags.includes(tag) ? 'is-active' : ''}`} onClick={() => toggle(tags, tag, setTags)}>
                  #{tag}
                  {tags.includes(tag) && <Check size={12} />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="modal-actions-row">
        <div className="modal-actions-left">
          {existing && <button className="btn btn-danger-ghost" onClick={remove}><Trash2 size={15} /> Delete filter</button>}
        </div>
        <div className="modal-actions-right">
          <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!canSave}>{existing ? 'Save filter' : 'Create filter'}</button>
        </div>
      </div>
    </Modal>
  );
}
