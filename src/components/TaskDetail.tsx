import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarClock,
  Check,
  CheckSquare2,
  Clock,
  Copy,
  Flag,
  Link2,
  List as ListIcon,
  MapPin,
  MessageSquare,
  Paperclip,
  Plus,
  Repeat2,
  Send,
  Share2,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type { Priority, Repeat } from '../types';
import { dateKey, dateTime, fullDate, prettyDay, prettyTime, timeAgo } from '../lib/date';
import { currentUser, useStore } from '../lib/store';
import { newSubtask, PRIORITY_COLOR, PRIORITY_LABEL, REMINDER_OPTIONS, repeatEveryValue, REPEAT_LABEL, repeatUnit, uid } from '../lib/tasks';
import { useUi } from '../lib/ui';
import { Avatar } from './Avatar';
import { Markdown } from './Markdown';

const REPEAT_OPTIONS: Repeat[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
const MAX_FILE = 1_400_000;

export function TaskDetail({ taskId }: { taskId: string }) {
  const { data, updateTask, toggleTask, deleteTask, duplicateTask, notify } = useStore();
  const { openTask, openModal } = useUi();
  const task = data.tasks.find((t) => t.id === taskId);

  const [notesTab, setNotesTab] = useState<'write' | 'preview'>('write');
  const [subtaskInput, setSubtaskInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [locating, setLocating] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNotesTab('write');
    setSubtaskInput('');
    setTagInput('');
    setCommentInput('');
    setLocationLabel(task?.location?.label ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  useEffect(() => {
    if (task?.location?.label !== undefined) setLocationLabel(task.location.label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.location?.label]);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [task?.title, taskId]);

  if (!task) return null;

  const list = data.lists.find((l) => l.id === task.listId);
  const me = currentUser(data);
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;
  const subProgress = task.subtasks.length ? Math.round((doneSubtasks / task.subtasks.length) * 100) : 0;
  const dueAt = dateTime(task.dueDate, task.dueTime);
  const hasTimedReminder = task.reminders.length > 0 && !!task.dueTime && !!task.dueDate;

  const addTag = () => {
    const value = tagInput.trim().replace(/^#/, '').replace(/\s+/g, '-').toLowerCase();
    if (!value) return;
    if (!task.tags.some((t) => t.toLowerCase() === value)) updateTask(task.id, { tags: [...task.tags, value] });
    setTagInput('');
  };

  const addSubtask = () => {
    const value = subtaskInput.trim();
    if (!value) return;
    updateTask(task.id, { subtasks: [...task.subtasks, newSubtask(value)] });
    setSubtaskInput('');
  };

  const toggleSubtask = (subId: string) => {
    updateTask(task.id, { subtasks: task.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s)) });
  };

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((file) => {
      if (file.size > MAX_FILE) {
        notify(`“${file.name}” is too large. Keep attachments under 1.4 MB for local storage.`, 'warning');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const current = data.tasks.find((t) => t.id === task.id);
        if (!current) return;
        updateTask(task.id, {
          attachments: [
            ...current.attachments,
            { id: uid('att'), name: file.name, type: file.type || 'application/octet-stream', dataUrl: reader.result },
          ],
        });
        notify(`Attached ${file.name}`, 'success');
      };
      reader.readAsDataURL(file);
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const pinLocation = () => {
    if (!('geolocation' in navigator)) {
      notify('Location is not available in this browser.', 'warning');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const label = locationLabel.trim() || 'Pinned place';
        updateTask(task.id, { location: { label, lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)) } });
        setLocationLabel(label);
        notify('Location reminder pinned. Tempo will remind you when you are nearby.', 'success');
      },
      () => {
        setLocating(false);
        notify('Could not get your location. Check browser permission.', 'warning');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60_000 },
    );
  };

  const submitComment = () => {
    const text = commentInput.trim();
    if (!text) return;
    updateTask(task.id, {
      comments: [...task.comments, { id: uid('cm'), authorId: data.currentUserId, text, createdAt: new Date().toISOString() }],
    });
    setCommentInput('');
  };

  const remove = () => {
    if (window.confirm(`Delete “${task.title}”? This cannot be undone.`)) {
      deleteTask(task.id);
      openTask(null);
    }
  };

  return (
    <aside className="detail-panel" aria-label="Task details">
      <div className="detail-top">
        <button
          className={`task-check task-check-lg ${task.completed ? 'is-checked' : ''}`}
          onClick={() => toggleTask(task.id)}
          aria-label={task.completed ? 'Mark task as active' : 'Complete task'}
        >
          {task.completed && <Check size={17} strokeWidth={3} />}
        </button>
        <span className="detail-list-chip" style={{ color: list?.color }}>
          <span className="detail-list-dot" style={{ background: list?.color }} />
          {list?.name ?? 'Inbox'}
        </span>
        {task.dueDate && !task.completed && (
          <span className="detail-due-note">{task.dueDate === dateKey() ? 'Due today' : `Due ${prettyDay(task.dueDate)}`}</span>
        )}
        <div className="detail-top-actions">
          <button className="icon-btn" onClick={() => openModal({ type: 'share', listId: task.listId })} title="Share list" aria-label="Share list">
            <Share2 size={16} />
          </button>
          <button className="icon-btn" onClick={() => duplicateTask(task.id)} title="Duplicate task" aria-label="Duplicate task">
            <Copy size={16} />
          </button>
          <button className="icon-btn danger-hover" onClick={remove} title="Delete task" aria-label="Delete task">
            <Trash2 size={16} />
          </button>
          <button className="icon-btn" onClick={() => openTask(null)} title="Close details" aria-label="Close task details">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="detail-scroll">
        <textarea
          ref={titleRef}
          className={`detail-title ${task.completed ? 'is-completed' : ''}`}
          value={task.title}
          rows={1}
          onChange={(e) => updateTask(task.id, { title: e.target.value })}
          aria-label="Task title"
          placeholder="Task title"
        />

        {task.completed && task.completedAt && (
          <div className="detail-completed-banner">
            <CheckSquare2 size={15} /> Completed {prettyDay(dateKey(new Date(task.completedAt)))} at {new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(task.completedAt))}
          </div>
        )}

        <section className="detail-section">
          <div className="prop-row">
            <div className="prop-label"><ListIcon size={15} /><span>List</span></div>
            <div className="prop-control">
              <select
                className="field field-select"
                value={task.listId}
                onChange={(e) => {
                  const next = data.lists.find((l) => l.id === e.target.value);
                  updateTask(task.id, { listId: e.target.value });
                  if (next) notify(`Moved to ${next.name}`, 'success');
                }}
                aria-label="List"
              >
                {data.lists.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="prop-row">
            <div className="prop-label"><CalendarClock size={15} /><span>Due</span></div>
            <div className="prop-control prop-inline">
              <input
                type="date"
                className="field field-date"
                value={task.dueDate ?? ''}
                onChange={(e) => updateTask(task.id, { dueDate: e.target.value || undefined, ...(e.target.value ? {} : { reminders: [], location: null, constantReminder: false }) })}
                aria-label="Due date"
              />
              <input
                type="time"
                className="field field-time"
                value={task.dueTime ?? ''}
                onChange={(e) => updateTask(task.id, { dueTime: e.target.value || undefined })}
                aria-label="Due time"
              />
              {(task.dueDate || task.dueTime) && (
                <button className="clear-mini" onClick={() => updateTask(task.id, { dueDate: undefined, dueTime: undefined, reminders: [] })} title="Clear due date" aria-label="Clear due date">
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="prop-row">
            <div className="prop-label"><Clock size={15} /><span>Estimate</span></div>
            <div className="prop-control prop-inline">
              <input
                type="number"
                min={0}
                step={15}
                className="field field-number"
                placeholder="—"
                value={task.durationMin ?? ''}
                onChange={(e) => updateTask(task.id, { durationMin: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) })}
                aria-label="Estimated minutes"
              />
              <span className="prop-hint">minutes</span>
              <span className="prop-hint sep">·</span>
              <span className="prop-hint">used on the timeline</span>
            </div>
          </div>

          <div className="prop-row">
            <div className="prop-label"><Flag size={15} /><span>Priority</span></div>
            <div className="prop-control priority-seg" role="group" aria-label="Priority">
              {(['none', 'low', 'medium', 'high'] as Priority[]).map((p) => (
                <button
                  key={p}
                  className={`priority-opt ${task.priority === p ? 'is-active' : ''}`}
                  style={task.priority === p ? { color: p === 'none' ? 'var(--text)' : PRIORITY_COLOR[p], borderColor: p === 'none' ? 'var(--border-strong)' : PRIORITY_COLOR[p], background: p === 'none' ? 'var(--surface-3)' : `${PRIORITY_COLOR[p]}14` } : undefined}
                  onClick={() => updateTask(task.id, { priority: p })}
                  title={PRIORITY_LABEL[p]}
                >
                  <Flag size={13} fill={p !== 'none' && task.priority === p ? PRIORITY_COLOR[p] : 'none'} />
                  {p === 'none' ? 'None' : PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </div>

          <div className="prop-row">
            <div className="prop-label"><Repeat2 size={15} /><span>Repeat</span></div>
            <div className="prop-control">
              <select className="field field-select" value={task.repeat} onChange={(e) => updateTask(task.id, { repeat: e.target.value as Repeat, ...(e.target.value === 'none' ? { repeatEvery: undefined, repeatAnchorDate: undefined, repeatDays: undefined } : e.target.value !== 'weekly' ? { repeatDays: undefined } : {}) })} aria-label="Repeat rule">
                {REPEAT_OPTIONS.map((r) => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
              </select>
              {task.repeat !== 'none' && (
                <div className="repeat-every-row">
                  <span>Every</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    className="field field-number"
                    value={task.repeatEvery ?? 1}
                    onChange={(e) => updateTask(task.id, { repeatEvery: repeatEveryValue(Number(e.target.value) || 1) })}
                    aria-label={`Repeat every how many ${repeatUnit(task.repeat)}s`}
                  />
                  <span>{repeatUnit(task.repeat)}{repeatEveryValue(task.repeatEvery) === 1 ? '' : 's'}</span>
                </div>
              )}
              {task.repeat === 'weekly' && (
                <div className="repeat-days-row">
                  <span>On</span>
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, day) => {
                    const active = (task.repeatDays ?? []).includes(day);
                    return (
                      <button
                        key={label}
                        type="button"
                        className={`repeat-day-chip ${active ? 'is-active' : ''}`}
                        onClick={() => {
                          const cur = task.repeatDays ?? [];
                          const next = active ? cur.filter((d) => d !== day) : [...cur, day].sort((a, b) => a - b);
                          updateTask(task.id, { repeatDays: next.length > 0 ? next : undefined });
                        }}
                        aria-pressed={active}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="detail-section">
          <div className="detail-section-head">
            <h3><StickyNote size={15} /> Notes</h3>
            <div className="mini-tabs">
              <button className={notesTab === 'write' ? 'is-active' : ''} onClick={() => setNotesTab('write')}>Write</button>
              <button className={notesTab === 'preview' ? 'is-active' : ''} onClick={() => setNotesTab('preview')}>Preview</button>
            </div>
          </div>
          {notesTab === 'write' ? (
            <>
              <textarea
                className="field notes-area"
                placeholder="Add context, links, or a rough plan… Markdown works here."
                value={task.notes}
                onChange={(e) => updateTask(task.id, { notes: e.target.value })}
                rows={6}
              />
            </>
          ) : (
            <div className="notes-preview"><Markdown text={task.notes} /></div>
          )}
        </section>

        <section className="detail-section">
          <div className="detail-section-head">
            <h3><CheckSquare2 size={15} /> Subtasks {task.subtasks.length > 0 && <span className="head-count">{doneSubtasks}/{task.subtasks.length}</span>}</h3>
          </div>
          {task.subtasks.length > 0 && (
            <div className="sub-progress"><span style={{ width: `${subProgress}%` }} /></div>
          )}
          <div className="subtask-list">
            {task.subtasks.map((sub) => (
              <div key={sub.id} className={`subtask ${sub.done ? 'is-done' : ''}`}>
                <button className={`task-check task-check-sm ${sub.done ? 'is-checked' : ''}`} onClick={() => toggleSubtask(sub.id)} aria-label={sub.done ? 'Mark subtask active' : 'Complete subtask'}>
                  {sub.done && <Check size={11} strokeWidth={3.2} />}
                </button>
                <span>{sub.title}</span>
                <button className="row-x" onClick={() => updateTask(task.id, { subtasks: task.subtasks.filter((s) => s.id !== sub.id) })} aria-label={`Remove subtask ${sub.title}`}>
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="subtask-add">
            <Plus size={15} />
            <input
              value={subtaskInput}
              onChange={(e) => setSubtaskInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSubtask(); } }}
              enterKeyHint="done"
              inputMode="text"
              autoCapitalize="sentences"
              placeholder="Add a subtask"
              aria-label="New subtask"
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={addSubtask} disabled={!subtaskInput.trim()} aria-label="Add subtask">Add</button>
          </div>
        </section>

        <section className="detail-section">
          <div className="prop-row">
            <div className="prop-label"><Link2 size={15} /><span>Tags</span></div>
            <div className="prop-control tag-editor">
              {task.tags.map((tag) => (
                <span key={tag} className="tag-chip">
                  #{tag}
                  <button onClick={() => updateTask(task.id, { tags: task.tags.filter((t) => t !== tag) })} aria-label={`Remove tag ${tag}`}><X size={11} /></button>
                </span>
              ))}
              <input
                className="tag-input"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag();
                  } else if (e.key === 'Backspace' && !tagInput && task.tags.length) {
                    updateTask(task.id, { tags: task.tags.slice(0, -1) });
                  }
                }}
                onBlur={addTag}
                placeholder={task.tags.length ? 'Add…' : 'Add a tag'}
                aria-label="Add tag"
              />
            </div>
          </div>

          <div className="prop-row">
            <div className="prop-label"><Bell size={15} /><span>Remind</span></div>
            <div className="prop-control">
              <div className="reminder-grid">
                {REMINDER_OPTIONS.map((opt) => {
                  const active = task.reminders.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      className={`reminder-chip ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        if (!task.dueDate) {
                          notify('Add a due date first, then choose a reminder.');
                          return;
                        }
                        updateTask(task.id, { reminders: active ? task.reminders.filter((v) => v !== opt.value) : [...task.reminders, opt.value].sort((a, b) => a - b) });
                      }}
                      aria-pressed={active}
                    >
                      {active && <Check size={11} />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <label className="switch-row">
                <span><BellRing size={14} /> Keep reminding until I finish</span>
                <input
                  type="checkbox"
                  className="switch-input"
                  checked={task.constantReminder}
                  onChange={(e) => {
                    if (e.target.checked && !task.dueDate) {
                      notify('Add a due date first.');
                      return;
                    }
                    updateTask(task.id, { constantReminder: e.target.checked });
                  }}
                />
                <span className="switch-ui" />
              </label>
            </div>
          </div>

          <div className="prop-row">
            <div className="prop-label"><MapPin size={15} /><span>Place</span></div>
            <div className="prop-control">
              {task.location ? (
                <div className="location-pin">
                  <MapPin size={14} />
                  <div>
                    <strong>{task.location.label}</strong>
                    <span>{task.location.lat.toFixed(3)}, {task.location.lng.toFixed(3)} · reminds within 300 m</span>
                  </div>
                  <button className="row-x" onClick={() => updateTask(task.id, { location: null })} aria-label="Remove location reminder"><X size={14} /></button>
                </div>
              ) : (
                <div className="location-add">
                  <input
                    className="field"
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder="e.g. Friday Market"
                    aria-label="Location label"
                  />
                  <button className="btn btn-ghost btn-sm" onClick={pinLocation} disabled={locating}>
                    <MapPin size={13} /> {locating ? 'Locating…' : 'Pin here'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="detail-section">
          <div className="detail-section-head">
            <h3><Paperclip size={15} /> Attachments {task.attachments.length > 0 && <span className="head-count">{task.attachments.length}</span>}</h3>
            <button className="link-btn" onClick={() => fileRef.current?.click()}><Plus size={13} /> Add file</button>
            <input ref={fileRef} type="file" hidden multiple onChange={(e) => onFiles(e.target.files)} />
          </div>
          {task.attachments.length === 0 ? (
            <button className="attach-drop" onClick={() => fileRef.current?.click()}>
              <Paperclip size={16} />
              <span>Add images or files <em>(up to 1.4 MB each)</em></span>
            </button>
          ) : (
            <div className="attachment-grid">
              {task.attachments.map((att) => (
                <div key={att.id} className={`attachment ${att.type.startsWith('image/') ? 'is-image' : ''}`}>
                  {att.type.startsWith('image/') ? (
                    <img src={att.dataUrl} alt={att.name} />
                  ) : (
                    <div className="attachment-file"><Paperclip size={18} /><span>{att.name}</span></div>
                  )}
                  <button className="attachment-x" onClick={() => updateTask(task.id, { attachments: task.attachments.filter((a) => a.id !== att.id) })} aria-label={`Remove ${att.name}`}>
                    <X size={12} />
                  </button>
                  {att.type.startsWith('image/') && <span className="attachment-name">{att.name}</span>}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="detail-section">
          <div className="detail-section-head">
            <h3>Assigned to</h3>
          </div>
          <div className="assignee-row">
            {data.collaborators.map((person) => {
              const active = task.assignees.includes(person.id);
              return (
                <button
                  key={person.id}
                  className={`assignee-chip ${active ? 'is-active' : ''}`}
                  onClick={() => updateTask(task.id, { assignees: active ? task.assignees.filter((id) => id !== person.id) : [...task.assignees, person.id] })}
                  title={`${person.name} · ${person.email}`}
                >
                  <Avatar person={person} size={22} />
                  <span>{person.name.split(' ')[0]}</span>
                  {active && <Check size={12} />}
                </button>
              );
            })}
          </div>
        </section>

        <section className="detail-section">
          <div className="detail-section-head">
            <h3><MessageSquare size={15} /> Comments {task.comments.length > 0 && <span className="head-count">{task.comments.length}</span>}</h3>
          </div>
          <div className="comment-list">
            {task.comments.length === 0 && <div className="comment-empty">No comments yet. Leave a note for your team.</div>}
            {task.comments.map((comment) => {
              const author = data.collaborators.find((c) => c.id === comment.authorId) ?? me;
              return (
                <div key={comment.id} className="comment">
                  <Avatar person={author} size={28} />
                  <div className="comment-main">
                    <div className="comment-head">
                      <strong>{author?.name ?? 'Someone'}</strong>
                      <span>{timeAgo(comment.createdAt)}</span>
                      {(comment.authorId === data.currentUserId || data.currentUserId === 'u-alex') && (
                        <button className="comment-x" onClick={() => updateTask(task.id, { comments: task.comments.filter((c) => c.id !== comment.id) })} aria-label="Delete comment">
                          <X size={12} />
                        </button>
                      )}
                    </div>
                    <p>{comment.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="comment-add">
            <Avatar person={me} size={28} />
            <input
              className="field"
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submitComment(); }}
              placeholder="Write a comment…"
              aria-label="New comment"
            />
            <button className="icon-btn send-btn" onClick={submitComment} disabled={!commentInput.trim()} aria-label="Send comment">
              <Send size={15} />
            </button>
          </div>
        </section>

        <div className="detail-foot">
          Created {prettyDay(dateKey(new Date(task.createdAt)), { year: true })}
          {dueAt ? ` · Due ${fullDate(task.dueDate!)}${task.dueTime ? ` at ${prettyTime(task.dueTime)}` : ''}` : ''}
        </div>
      </div>
    </aside>
  );
}
