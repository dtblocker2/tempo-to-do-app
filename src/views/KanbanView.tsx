import { useMemo, useState, type DragEvent, type FormEvent } from 'react';
import { CalendarDays, Check, Clock, Flag, Pencil, Plus, SquareKanban, Trash2, X } from 'lucide-react';
import type { KanbanBoard, Task } from '../types';
import { dateKey, shortDate, prettyDay, prettyTime } from '../lib/date';
import { parseTaskInputs } from '../lib/nlp';
import { useStore } from '../lib/store';
import { PRIORITY_COLOR } from '../lib/tasks';
import { useUi } from '../lib/ui';

const formatDuration = (min?: number): string => {
  if (!min) return '';
  if (min >= 60) return `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}`;
  return `${min}m`;
};

export function KanbanView() {
  const { data, addTask, updateTask, toggleTask, addBoard, updateBoard, deleteBoard, addBoardColumn, updateBoardColumn, deleteBoardColumn, notify } = useStore();
  const { openTask } = useUi();

  const [activeBoardId, setActiveBoardId] = useState<string | null>(data.boards[0]?.id ?? null);
  const board: KanbanBoard | null = data.boards.find((b) => b.id === activeBoardId) ?? data.boards[0] ?? null;

  const [newBoardOpen, setNewBoardOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [editingBoard, setEditingBoard] = useState(false);
  const [boardDraft, setBoardDraft] = useState('');

  const [addingCol, setAddingCol] = useState(false);
  const [colDraft, setColDraft] = useState('');
  const [editingCol, setEditingCol] = useState<string | null>(null);
  const [colTitleDraft, setColTitleDraft] = useState('');

  const [addingCardCol, setAddingCardCol] = useState<string | null>(null);
  const [cardDraft, setCardDraft] = useState('');
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  const cardsByColumn = useMemo(() => {
    const map: Record<string, Task[]> = {};
    if (!board) return map;
    board.columns.forEach((col) => {
      map[col.id] = data.tasks
        .filter((t) => t.boardId === board.id && t.columnId === col.id)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || a.order - b.order);
    });
    return map;
  }, [board, data.tasks]);

  const totalCards = board ? board.columns.reduce((sum, col) => sum + (cardsByColumn[col.id]?.length ?? 0), 0) : 0;
  const openCards = board ? board.columns.reduce((sum, col) => sum + (cardsByColumn[col.id]?.filter((t) => !t.completed).length ?? 0), 0) : 0;

  const createBoard = (e: FormEvent) => {
    e.preventDefault();
    const name = newBoardName.trim();
    if (!name) return;
    const created = addBoard(name);
    setActiveBoardId(created.id);
    setNewBoardName('');
    setNewBoardOpen(false);
    setEditingBoard(false);
  };

  const saveBoardName = () => {
    if (!board) return;
    const name = boardDraft.trim();
    if (name && name !== board.name) updateBoard(board.id, { name });
    setEditingBoard(false);
  };

  const removeBoard = () => {
    if (!board) return;
    const remaining = data.boards.filter((b) => b.id !== board.id);
    deleteBoard(board.id);
    setActiveBoardId(remaining[0]?.id ?? null);
    setEditingBoard(false);
  };

  const createColumn = (e: FormEvent) => {
    e.preventDefault();
    if (!board) return;
    const title = colDraft.trim();
    if (!title) return;
    addBoardColumn(board.id, title);
    setColDraft('');
    setAddingCol(false);
  };

  const saveColumnTitle = (colId: string) => {
    if (!board) return;
    const title = colTitleDraft.trim();
    if (title) updateBoardColumn(board.id, colId, { title });
    setEditingCol(null);
  };

  const addCard = (colId: string) => {
    if (!board) return;
    const raw = cardDraft.trim();
    if (!raw) return;
    parseTaskInputs(raw, data.lists, new Date()).forEach((parsed) => {
      addTask({
        title: parsed.title,
        listId: parsed.listId ?? 'inbox',
        dueDate: parsed.dueDate,
        dueTime: parsed.dueTime,
        priority: parsed.priority,
        tags: parsed.tags,
        repeat: parsed.repeat,
        durationMin: parsed.durationMin,
        boardId: board.id,
        columnId: colId,
      });
    });
    setCardDraft('');
    setAddingCardCol(null);
  };

  const dropOnColumn = (colId: string, e: DragEvent) => {
    e.preventDefault();
    setDragOverCol(null);
    if (!board) return;
    const taskId = e.dataTransfer.getData('text/plain');
    const task = data.tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (task.boardId === board.id && task.columnId === colId) return;
    const col = board.columns.find((c) => c.id === colId);
    updateTask(task.id, { boardId: board.id, columnId: colId });
    notify(`Moved “${task.title}” to ${col?.title ?? 'column'}`, 'success');
  };

  return (
    <div className="tool-page kanban-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Kanban tasker</h1>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => { setNewBoardOpen(true); setEditingBoard(false); }}>
              <Plus size={16} /> New board
            </button>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <div className="kb-boards-bar panel">
          <div className="kb-board-tabs" role="tablist" aria-label="Kanban boards">
            {data.boards.map((b) => {
              const count = data.tasks.filter((t) => t.boardId === b.id).length;
              return (
                <button
                  key={b.id}
                  role="tab"
                  aria-selected={board?.id === b.id}
                  className={`kb-board-tab ${board?.id === b.id ? 'is-active' : ''}`}
                  onClick={() => { setActiveBoardId(b.id); setEditingBoard(false); setEditingCol(null); setAddingCardCol(null); setDragOverCol(null); }}
                >
                  <SquareKanban size={15} />
                  <span>{b.name}</span>
                  <em>{count}</em>
                </button>
              );
            })}
            {data.boards.length === 0 && <span className="kb-no-boards">No boards yet.</span>}
          </div>
          <button className="btn btn-ghost btn-sm kb-new-board-inline" onClick={() => { setNewBoardOpen(true); setEditingBoard(false); }}>
            <Plus size={14} /> New board
          </button>
        </div>

        {newBoardOpen && (
          <form className="panel kb-inline-board-form" onSubmit={createBoard}>
            <SquareKanban size={17} />
            <input
              autoFocus
              className="field"
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
              placeholder="Board name, e.g. Website refresh…"
              aria-label="New board name"
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!newBoardName.trim()}>Create board</button>
            <button type="button" className="icon-btn" onClick={() => { setNewBoardOpen(false); setNewBoardName(''); }} aria-label="Cancel new board"><X size={15} /></button>
          </form>
        )}

        {!board ? (
          <div className="panel kb-empty">
            <span className="kb-empty-icon"><SquareKanban size={24} /></span>
            <h2>Start with a board</h2>
            <button className="btn btn-primary" onClick={() => setNewBoardOpen(true)}><Plus size={15} /> New board</button>
          </div>
        ) : (
          <>
            <div className="panel kb-board-head">
              <div className="kb-board-title">
                <span className="eyebrow">Board</span>
                {editingBoard ? (
                  <form
                    className="kb-inline-form"
                    onSubmit={(e) => { e.preventDefault(); saveBoardName(); }}
                  >
                    <input
                      autoFocus
                      className="field"
                      value={boardDraft}
                      onChange={(e) => setBoardDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Escape') setEditingBoard(false); }}
                      aria-label="Board name"
                    />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!boardDraft.trim()}>Save</button>
                    <button type="button" className="icon-btn" onClick={() => setEditingBoard(false)} aria-label="Cancel rename"><X size={15} /></button>
                  </form>
                ) : (
                  <h2>{board.name}</h2>
                )}
                <p>{board.description || `${board.columns.length} ${board.columns.length === 1 ? 'column' : 'columns'} · ${openCards} open ${openCards === 1 ? 'card' : 'cards'}`}</p>
              </div>
              <div className="kb-board-actions">
                <span className="pill">{totalCards} {totalCards === 1 ? 'card' : 'cards'}</span>
                <button className="icon-btn" onClick={() => { setBoardDraft(board.name); setEditingBoard(true); }} aria-label="Rename board" title="Rename board"><Pencil size={15} /></button>
                <button className="icon-btn kb-danger-btn" onClick={removeBoard} aria-label="Delete board" title="Delete board"><Trash2 size={15} /></button>
              </div>
            </div>

            <div className="kb-columns">
              {board.columns.map((col) => {
                const cards = cardsByColumn[col.id] ?? [];
                return (
                  <section
                    key={col.id}
                    className={`kb-column ${dragOverCol === col.id ? 'is-over' : ''}`}
                    style={{ '--kb-col': col.color } as React.CSSProperties}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setDragOverCol(col.id);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverCol((cur) => (cur === col.id ? null : cur));
                    }}
                    onDrop={(e) => dropOnColumn(col.id, e)}
                  >
                    <div className="kb-col-head">
                      <span className="kb-col-mark" />
                      {editingCol === col.id ? (
                        <form
                          className="kb-col-edit"
                          onSubmit={(e) => { e.preventDefault(); saveColumnTitle(col.id); }}
                        >
                          <input
                            autoFocus
                            className="field"
                            value={colTitleDraft}
                            onChange={(e) => setColTitleDraft(e.target.value)}
                            onBlur={() => saveColumnTitle(col.id)}
                            onKeyDown={(e) => { if (e.key === 'Escape') setEditingCol(null); }}
                            aria-label="Column name"
                          />
                        </form>
                      ) : (
                        <h3>{col.title}<span>{cards.length}</span></h3>
                      )}
                      {editingCol !== col.id && (
                        <div className="kb-col-actions">
                          <button className="mini-icon-btn" onClick={() => { setEditingCol(col.id); setColTitleDraft(col.title); }} aria-label={`Rename ${col.title} column`} title="Rename column"><Pencil size={13} /></button>
                          <button className="mini-icon-btn" onClick={() => deleteBoardColumn(board.id, col.id)} aria-label={`Delete ${col.title} column`} title="Delete column"><Trash2 size={13} /></button>
                        </div>
                      )}
                    </div>

                    <div className="kb-col-cards">
                      {cards.length === 0 && (
                        <div className="kb-col-empty">
                          <span>No cards here</span>
                          <em>Drop a card or add one below</em>
                        </div>
                      )}
                      {cards.map((task) => {
                        const list = data.lists.find((l) => l.id === task.listId);
                        const color = list?.color ?? '#4f6ef7';
                        return (
                          <article
                            key={task.id}
                            className={`kb-card ${task.completed ? 'is-done' : ''}`}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', task.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onClick={() => openTask(task.id)}
                          >
                            <div className="kb-card-top">
                              <button
                                className={`kb-check ${task.completed ? 'is-done' : ''}`}
                                onClick={(e) => { e.stopPropagation(); toggleTask(task.id); }}
                                aria-label={task.completed ? `Mark ${task.title} as not done` : `Complete ${task.title}`}
                              >
                                {task.completed && <Check size={12} strokeWidth={3} />}
                              </button>
                              <strong>{task.title}</strong>
                            </div>
                            {task.tags.length > 0 && (
                              <div className="kb-tags">
                                {task.tags.slice(0, 3).map((tag) => <span key={tag}>#{tag}</span>)}
                              </div>
                            )}
                            <div className="kb-card-meta">
                              {task.dueDate && (
                                <span className={task.dueDate < dateKey() && !task.completed ? 'is-overdue' : ''}>
                                  <CalendarDays size={12} /> {shortDate(task.dueDate)}{task.dueTime ? ` · ${prettyTime(task.dueTime)}` : ''}
                                </span>
                              )}
                              {task.durationMin ? <span><Clock size={12} /> {formatDuration(task.durationMin)}</span> : null}
                              {list && <span className="kb-list"><i style={{ background: color }} /> {list.name}</span>}
                              {task.priority !== 'none' && <Flag size={12} style={{ color: PRIORITY_COLOR[task.priority] }} aria-label={`${task.priority} priority`} />}
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {addingCardCol === col.id ? (
                      <form
                        className="kb-card-form"
                        onSubmit={(e) => { e.preventDefault(); addCard(col.id); }}
                      >
                        <input
                          autoFocus
                          className="field"
                          value={cardDraft}
                          onChange={(e) => setCardDraft(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Escape') { setAddingCardCol(null); setCardDraft(''); } }}
                          placeholder="Card title… try “Call Sam tomorrow 3pm !high”"
                          aria-label={`Add card to ${col.title}`}
                        />
                        <div className="kb-card-form-actions">
                          <button type="submit" className="btn btn-primary btn-sm" disabled={!cardDraft.trim()}>Add card</button>
                          <button type="button" className="icon-btn" onClick={() => { setAddingCardCol(null); setCardDraft(''); }} aria-label="Cancel add card"><X size={15} /></button>
                        </div>
                      </form>
                    ) : (
                      <button className="kb-add-card" onClick={() => { setAddingCardCol(col.id); setCardDraft(''); }}>
                        <Plus size={15} /> Add card
                      </button>
                    )}
                  </section>
                );
              })}

              <div className="kb-add-column-wrap">
                {addingCol ? (
                  <form className="kb-add-column-form" onSubmit={createColumn}>
                    <input
                      autoFocus
                      className="field"
                      value={colDraft}
                      onChange={(e) => setColDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Escape') { setAddingCol(false); setColDraft(''); } }}
                      placeholder="Column name…"
                      aria-label="New column name"
                    />
                    <div className="kb-card-form-actions">
                      <button type="submit" className="btn btn-primary btn-sm" disabled={!colDraft.trim()}>Add column</button>
                      <button type="button" className="icon-btn" onClick={() => { setAddingCol(false); setColDraft(''); }} aria-label="Cancel add column"><X size={15} /></button>
                    </div>
                  </form>
                ) : (
                  <button className="kb-add-column" onClick={() => setAddingCol(true)}>
                    <Plus size={16} /> Add column
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
