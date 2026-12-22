import { useMemo, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { timeAgo } from '../lib/date';
import { pruneTrash, trashCounts } from '../lib/trash';
import { useStore } from '../lib/store';
import { EmptyState } from '../components/EmptyState';

export function TrashView() {
  const { data, restoreTrash, deleteTrash, emptyTrash } = useStore();
  const items = useMemo(() => pruneTrash(data.trash), [data.trash]);
  const counts = trashCounts(data.trash);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  return (
    <div className="tool-page trash-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Trash</h1>
            <p className="page-sub">
              {items.length === 0
                ? 'Nothing here. Deleted tasks and diary entries appear for 30 days.'
                : `${counts.tasks} ${counts.tasks === 1 ? 'task' : 'tasks'} and ${counts.diaries} ${counts.diaries === 1 ? 'diary entry' : 'diary entries'} waiting to be restored.`}
            </p>
          </div>
          {items.length > 0 && (
            <div className="page-head-actions">
              {confirmEmpty ? (
                <>
                  <button className="btn btn-ghost btn-sm" onClick={() => setConfirmEmpty(false)}>Keep them</button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => { emptyTrash(); setConfirmEmpty(false); }}
                  >
                    <Trash2 size={14} /> Delete all
                  </button>
                </>
              ) : (
                <button className="btn btn-danger-ghost btn-sm" onClick={() => setConfirmEmpty(true)}>
                  <Trash2 size={14} /> Empty trash
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="tool-content">
        <div className="panel trash-panel">
          <p className="settings-note">
            Deleted tasks and diary entries stay in Trash for 30 days. Restore them here, or delete them forever.
          </p>
          {items.length === 0 ? (
            <EmptyState title="Trash is empty" text="Deleted items will wait here for 30 days before they leave forever." />
          ) : (
            <ul className="backup-list">
              {items.map((entry) => (
                <li key={entry.id} className="backup-row">
                  <span className="backup-icon"><Trash2 size={16} /></span>
                  <div className="backup-info">
                    <strong>{entry.title}</strong>
                    <span>
                      {entry.kind === 'task' ? 'Task' : 'Diary entry'} · deleted {timeAgo(entry.deletedAt)}
                    </span>
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={() => restoreTrash(entry.id)}>
                    <RotateCcw size={13} /> Restore
                  </button>
                  <button
                    className="icon-btn danger-hover"
                    onClick={() => {
                      if (window.confirm(`Delete “${entry.title}” forever? This cannot be undone.`)) deleteTrash(entry.id);
                    }}
                    aria-label={`Delete “${entry.title}” forever`}
                    title="Delete forever"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}