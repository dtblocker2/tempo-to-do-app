import { useMemo, useState, type CSSProperties } from 'react';
import { Ban, CalendarClock, Check, ChevronLeft, ChevronRight, MapPin, Pencil, Phone, Plus, Trash2, TriangleAlert, User, UserCheck, X } from 'lucide-react';
import type { ClassInfo } from '../types';
import { addDaysKey, dateKey, prettyDay } from '../lib/date';
import { CLASS_COLORS, DAY_NAMES, DAY_ORDER, classSessionsOn, classStats, courseScore, scheduleLabel, type ClassSession } from '../lib/classes';
import { useStore } from '../lib/store';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';

function ClassEditorModal({ classId, onClose }: { classId?: string; onClose: () => void }) {
  const { data, addClass, updateClass, deleteClass, notify } = useStore();
  const existing = classId ? data.classes.find((c) => c.id === classId) : undefined;
  const today = dateKey();
  const [name, setName] = useState(existing?.name ?? '');
  const [professor, setProfessor] = useState(existing?.professor ?? '');
  const [contact, setContact] = useState(existing?.contact ?? '');
  const [office, setOffice] = useState(existing?.office ?? '');
  const [color, setColor] = useState(existing?.color ?? CLASS_COLORS[data.classes.length % CLASS_COLORS.length]);
  const [days, setDays] = useState<number[]>(existing?.days ?? [1, 3]);
  const [critical, setCritical] = useState(existing?.critical ?? 75);
  const [startDate, setStartDate] = useState(existing?.startDate ?? addDaysKey(today, -30));

  const canSave = name.trim().length > 0 && days.length > 0;

  const toggleDay = (d: number) => setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const save = () => {
    if (!canSave) return;
    const payload: Omit<ClassInfo, 'id' | 'createdAt'> = {
      name: name.trim(),
      professor: professor.trim(),
      contact: contact.trim(),
      office: office.trim(),
      color,
      days: DAY_ORDER.filter((d) => days.includes(d)),
      critical: Math.max(0, Math.min(100, Math.round(Number(critical) || 0))),
      startDate: startDate || today,
    };
    if (existing) updateClass(existing.id, payload);
    else addClass(payload);
    onClose();
  };

  const remove = () => {
    if (!existing) return;
    if (!window.confirm(`Delete “${existing.name}” and all of its attendance records?`)) return;
    deleteClass(existing.id);
    onClose();
  };

  return (
    <Modal
      title={existing ? 'Edit course' : 'Add a course'}
      onClose={onClose}
      size="md"
    >
      <div className="class-editor">
        <label className="form-field">
          <span>Course name</span>
          <input autoFocus className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Linear Algebra" maxLength={48} />
        </label>
        <div className="form-row-2">
          <label className="form-field">
            <span>Professor <em>optional</em></span>
            <input className="field" value={professor} onChange={(e) => setProfessor(e.target.value)} placeholder="e.g. Dr. Maya Chen" maxLength={48} />
          </label>
          <label className="form-field">
            <span>Contact details <em>optional</em></span>
            <input className="field" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Email or phone" maxLength={70} />
          </label>
        </div>
        <label className="form-field">
          <span>Office room address <em>optional</em></span>
          <input className="field" value={office} onChange={(e) => setOffice(e.target.value)} placeholder="e.g. Room 304, Science Hall" maxLength={70} />
        </label>

        <div className="form-field">
          <span>Meeting days</span>
          <div className="day-picks">
            {DAY_ORDER.map((d) => (
              <button key={d} type="button" className={`day-pick ${days.includes(d) ? 'is-active' : ''}`} onClick={() => toggleDay(d)} aria-pressed={days.includes(d)}>
                {DAY_NAMES[d]}
              </button>
            ))}
          </div>
          {days.length === 0 && <div className="field-hint is-warning">Choose at least one meeting day.</div>}
        </div>

        <div className="form-row-2">
          <div className="form-field">
            <span>Colour</span>
            <div className="color-row">
              {CLASS_COLORS.map((c) => (
                <button key={c} type="button" className={`color-swatch ${color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`}>
                  {color === c && <Check size={13} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>
          <div className="form-field">
            <span>Critical attendance level</span>
            <div className="att2-critical-input">
              <input type="number" min={0} max={100} className="field" value={critical} onChange={(e) => setCritical(Number(e.target.value))} aria-label="Critical attendance percent" />
              <em>% or below</em>
            </div>
            <div className="field-hint">A course turns critical below this percent.</div>
          </div>
        </div>

        <label className="form-field">
          <span>Count sessions from <em>start date</em></span>
          <input type="date" className="field" value={startDate} max={today} onChange={(e) => setStartDate(e.target.value)} />
        </label>
      </div>

      <div className="modal-actions-row">
        <div className="modal-actions-left">
          {existing && <button className="btn btn-danger-ghost" onClick={remove}><Trash2 size={15} /> Delete course</button>}
        </div>
        <div className="modal-actions-right">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!canSave}>{existing ? 'Save changes' : 'Add course'}</button>
        </div>
      </div>
    </Modal>
  );
}

export function AttendanceView() {
  const { data, markClass, clearClassMark, addExtraClass, rescheduleClass, notify, addCourseMark, updateCourseMark, deleteCourseMark } = useStore();
  const today = dateKey();
  const [recordDate, setRecordDate] = useState(today);
  const [editor, setEditor] = useState<{ open: boolean; classId?: string } | null>(null);
  const [extraClassId, setExtraClassId] = useState('');
  const [resClassId, setResClassId] = useState('');
  const [resFrom, setResFrom] = useState(today);
  const [resTo, setResTo] = useState(addDaysKey(today, 1));
  const [markEdit, setMarkEdit] = useState<{ classId: string; markId?: string } | null>(null);
  const [markTitle, setMarkTitle] = useState('');
  const [markGained, setMarkGained] = useState('');
  const [markTotal, setMarkTotal] = useState('');
  const [markWeight, setMarkWeight] = useState('');

  const openMarkForm = (classId: string, markId?: string) => {
    const cls = data.classes.find((c) => c.id === classId);
    const mark = markId ? cls?.marks?.find((m) => m.id === markId) : undefined;
    setMarkEdit({ classId, markId });
    setMarkTitle(mark?.title ?? '');
    setMarkGained(mark ? String(mark.gained) : '');
    setMarkTotal(mark ? String(mark.total) : '');
    setMarkWeight(mark ? String(mark.weight) : '1');
  };
  const saveMark = () => {
    if (!markEdit) return;
    const gained = Number(markGained);
    const total = Number(markTotal);
    const weight = Number(markWeight);
    if (!markTitle.trim() || !Number.isFinite(gained) || !Number.isFinite(total) || total <= 0) {
      notify('Enter a title, gained and total marks', 'warning');
      return;
    }
    const payload = { title: markTitle.trim(), gained: Math.max(0, gained), total: Math.max(1, total), weight: Number.isFinite(weight) && weight > 0 ? weight : 1 };
    if (markEdit.markId) updateCourseMark(markEdit.classId, markEdit.markId, payload);
    else addCourseMark(markEdit.classId, payload);
    setMarkEdit(null);
  };

  const statsList = useMemo(
    () => data.classes.map((cls) => ({ cls, stats: classStats(cls, data.classRecords, today) })),
    [data.classes, data.classRecords, today],
  );
  const totals = statsList.reduce((acc, { stats }) => ({ occurred: acc.occurred + stats.occurred, attended: acc.attended + stats.attended }), { occurred: 0, attended: 0 });
  const overall = totals.occurred === 0 ? null : Math.round((totals.attended / totals.occurred) * 100);
  const criticalCount = statsList.filter(({ stats }) => stats.critical).length;

  const sessionsForDate = useMemo(() => {
    const rows: { cls: ClassInfo; session: ClassSession }[] = [];
    data.classes.forEach((cls) => {
      classSessionsOn(cls, data.classRecords, recordDate).forEach((session) => rows.push({ cls, session }));
    });
    rows.sort((a, b) => a.session.date.localeCompare(b.session.date) || a.cls.name.localeCompare(b.cls.name));
    return rows;
  }, [data.classes, data.classRecords, recordDate]);

  const moveDay = (delta: number) => setRecordDate((d) => addDaysKey(d, delta));

  const addExtra = () => {
    if (!extraClassId) {
      notify('Choose a course first', 'warning');
      return;
    }
    const ok = addExtraClass(extraClassId, recordDate);
    if (ok) setExtraClassId('');
  };

  const moveClass = () => {
    if (!resClassId) {
      notify('Choose a course to reschedule', 'warning');
      return;
    }
    const cls = data.classes.find((c) => c.id === resClassId);
    if (!cls) return;
    const origin = classSessionsOn(cls, data.classRecords, resFrom);
    if (origin.length === 0) {
      notify(`No ${cls.name} session on ${prettyDay(resFrom)} to move`, 'warning');
      return;
    }
    if (rescheduleClass(resClassId, resFrom, resTo)) {
      setRecordDate(resTo);
    }
  };

  const selectedResClass = data.classes.find((c) => c.id === resClassId);

  return (
    <div className="tool-page attendance-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Attendance</h1>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => setEditor({ open: true })}><Plus size={16} /> Add course</button>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <div className="kpi-row attendance-kpis">
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><UserCheck size={19} /></span>
            <div><strong>{overall === null ? '—' : `${overall}%`}</strong><span>Overall attendance</span><small>{totals.attended} attended of {totals.occurred} held</small></div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: criticalCount > 0 ? '#fdecea' : '#e7f7f0', color: criticalCount > 0 ? '#e5534b' : '#0e9f76' }}><TriangleAlert size={19} /></span>
            <div><strong>{criticalCount}<em>{criticalCount === 1 ? ' course' : ' courses'}</em></strong><span>At critical level</span><small>Below the level you set for each course</small></div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><CalendarClock size={19} /></span>
            <div><strong>{data.classes.length}<em>{data.classes.length === 1 ? ' course' : ' courses'}</em></strong><span>On your schedule</span><small>Add or remove courses any time</small></div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#f1edff', color: '#7c5cff' }}><Check size={19} /></span>
            <div><strong>{sessionsForDate.length}<em>{sessionsForDate.length === 1 ? ' session' : ' sessions'}</em></strong><span>On {recordDate === today ? 'today' : prettyDay(recordDate)}</span><small>Answer yes, no, or cancelled</small></div>
          </div>
        </div>

        <div className="att2-layout">
          <section className="panel att2-classes">
            <div className="att2-head">
              <div>
                <h2>Your courses</h2>
              </div>
              <button className="btn btn-soft btn-sm" onClick={() => setEditor({ open: true })}><Plus size={15} /> Add course</button>
            </div>

            {data.classes.length === 0 ? (
              <EmptyState
                title="No courses yet"
                action={<button className="btn btn-primary" onClick={() => setEditor({ open: true })}><Plus size={15} /> Add your first course</button>}
              />
            ) : (
              <div className="att2-class-list">
                {statsList.map(({ cls, stats }) => {
                  const pct = stats.percent ?? 0;
                  const barColor = stats.critical ? '#e5534b' : cls.color;
                  const score = courseScore(cls);
                  const markCount = (cls.marks ?? []).length;
                  return (
                    <article key={cls.id} className={`att2-class ${stats.critical ? 'is-critical' : ''}`}>
                      <div className="att2-class-top">
                        <span className="att2-dot" style={{ background: cls.color }} />
                        <div className="att2-class-name">
                          <strong>{cls.name}</strong>
                          <span>{scheduleLabel(cls.days)} · counted from {prettyDay(cls.startDate)}</span>
                        </div>
                        {stats.critical ? (
                          <span className="att2-badge is-critical"><TriangleAlert size={12} /> Critical</span>
                        ) : stats.percent !== null ? (
                          <span className="att2-badge"><Check size={12} /> On track</span>
                        ) : (
                          <span className="att2-badge is-muted">No sessions yet</span>
                        )}
                        <div className="att2-class-actions">
                          <button className="icon-btn" onClick={() => setEditor({ open: true, classId: cls.id })} aria-label={`Edit ${cls.name}`} title="Edit course"><Pencil size={14} /></button>
                        </div>
                      </div>

                      <div className="att2-metrics">
                        <div className="att2-percent" style={{ color: barColor }}>
                          {stats.percent === null ? '—' : `${stats.percent}%`}
                          <em>attendance</em>
                        </div>
                        <div className="att2-bar-wrap">
                          <div className="att2-bar">
                            <i style={{ width: `${pct}%`, background: barColor }} />
                            <span style={{ left: `${cls.critical}%` }} title={`Critical level: ${cls.critical}%`} />
                          </div>
                          <span className="att2-counts">
                            {stats.attended} attended · {stats.occurred} held · {stats.cancelled} cancelled{stats.unmarked > 0 ? ` · ${stats.unmarked} not marked` : ''} · critical below {cls.critical}%
                          </span>
                        </div>
                      </div>

                      <div className="att2-marks">
                        <div className="att2-marks-head">
                          <span>Marks &amp; assessments</span>
                          <button className="btn btn-soft btn-sm" onClick={() => openMarkForm(cls.id)}><Plus size={13} /> Add mark</button>
                        </div>
                        {markCount === 0 && <p className="side-empty">No marks yet. Add a test, quiz or assignment.</p>}
                        {markCount > 0 && (
                          <div className="att2-score" title="Weighted score">
                            <div>
                              <span>Total score</span>
                              <strong>{score.percent === null ? '—' : `${score.percent}%`}</strong>
                            </div>
                            <em>weighted across {score.totalWeight} total weight</em>
                          </div>
                        )}
                        {(cls.marks ?? []).map((m) => {
                          const pct = m.total > 0 ? Math.round((m.gained / m.total) * 100) : 0;
                          return (
                            <div key={m.id} className="att2-mark-row">
                              <strong>{m.title}</strong>
                              <span>{m.gained} / {m.total} ({pct}%)</span>
                              <span>weight {m.weight}</span>
                              <button className="icon-btn" onClick={() => openMarkForm(cls.id, m.id)} aria-label={`Edit mark ${m.title}`} title="Edit mark"><Pencil size={13} /></button>
                              <button className="icon-btn" onClick={() => deleteCourseMark(cls.id, m.id)} aria-label={`Delete mark ${m.title}`} title="Delete mark"><Trash2 size={13} /></button>
                            </div>
                          );
                        })}
                        {markEdit?.classId === cls.id && (
                          <div className="att2-mark-form">
                            <input className="field" value={markTitle} onChange={(e) => setMarkTitle(e.target.value)} placeholder="Title, e.g. Midterm" aria-label="Mark title" />
                            <input className="field" type="number" min={0} value={markGained} onChange={(e) => setMarkGained(e.target.value)} placeholder="Gained" aria-label="Marks gained" />
                            <input className="field" type="number" min={1} value={markTotal} onChange={(e) => setMarkTotal(e.target.value)} placeholder="Out of" aria-label="Marks out of" />
                            <input className="field" type="number" min={0} step="any" value={markWeight} onChange={(e) => setMarkWeight(e.target.value)} placeholder="Weight" aria-label="Weightage" />
                            <button className="btn btn-primary btn-sm" onClick={saveMark}>Save</button>
                            <button className="btn btn-ghost btn-sm" onClick={() => setMarkEdit(null)}>Cancel</button>
                          </div>
                        )}
                      </div>

                      <div className="att2-details">
                        <span><User size={13} /> {cls.professor || 'No professor added'}</span>
                        <span><Phone size={13} /> {cls.contact || 'No contact details'}</span>
                        <span><MapPin size={13} /> {cls.office || 'No office room added'}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="att2-side">
            <section className="panel att2-record">
              <div className="att2-head">
                <div>
                  <h2>Mark attendance</h2>
                  <p>{recordDate === today ? 'Did you attend each session today?' : `Did you attend each session on ${prettyDay(recordDate, { weekday: true })}?`}</p>
                </div>
              </div>
              <div className="att2-datebar">
                <button className="icon-btn" onClick={() => moveDay(-1)} aria-label="Previous day"><ChevronLeft size={18} /></button>
                <input type="date" className="field" value={recordDate} onChange={(e) => setRecordDate(e.target.value || today)} aria-label="Attendance date" />
                <button className="icon-btn" onClick={() => moveDay(1)} aria-label="Next day"><ChevronRight size={18} /></button>
                {recordDate !== today && <button className="btn btn-ghost btn-sm" onClick={() => setRecordDate(today)}>Today</button>}
              </div>

              {sessionsForDate.length === 0 ? (
                <p className="side-empty">No sessions on {prettyDay(recordDate, { weekday: true })}. Add an extra session below or reschedule one.</p>
              ) : (
                <div className="att2-sessions">
                  {sessionsForDate.map(({ cls, session }) => {
                    const status = session.record?.status;
                    const isExtra = session.kind === 'extra';
                    const movedTo = session.record?.movedTo;
                    const movedFrom = session.record?.movedFrom;
                    return (
                      <div key={session.key} className={`att2-session ${status ? `is-${status}` : ''}`}>
                        <div className="att2-session-info">
                          <span className="att2-dot" style={{ background: cls.color }} />
                          <div>
                            <strong>{cls.name}</strong>
                            <span>
                              {movedFrom
                                ? `Rescheduled from ${prettyDay(movedFrom)}`
                                : isExtra
                                  ? 'Extra or rescheduled session'
                                  : scheduleLabel(cls.days)}
                              {movedTo ? ` · moved to ${prettyDay(movedTo)}` : ''}
                            </span>
                          </div>
                          {(status || isExtra) && (
                            <button className="link-btn att2-clear" onClick={() => clearClassMark(cls.id, session.date)}>
                              {isExtra ? 'Remove' : 'Clear'}
                            </button>
                          )}
                        </div>
                        <div className="att2-ask">{status ? (status === 'present' ? 'Marked attended' : status === 'absent' ? 'Marked missed' : 'Marked cancelled') : 'Did you attend?'}</div>
                        <div className="att2-answers">
                          <button className={`att2-ans is-yes ${status === 'present' ? 'is-active' : ''}`} onClick={() => markClass(cls.id, session.date, 'present', session.kind)} aria-pressed={status === 'present'}><Check size={14} /> Yes</button>
                          <button className={`att2-ans is-no ${status === 'absent' ? 'is-active' : ''}`} onClick={() => markClass(cls.id, session.date, 'absent', session.kind)} aria-pressed={status === 'absent'}><X size={14} /> No</button>
                          <button className={`att2-ans is-cancel ${status === 'cancelled' ? 'is-active' : ''}`} onClick={() => markClass(cls.id, session.date, 'cancelled', session.kind)} aria-pressed={status === 'cancelled'}><Ban size={13} /> Cancelled</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="panel att2-tools">
              <h3>Extra session</h3>
              <p className="field-hint">Was there an extra session on {prettyDay(recordDate)}?</p>
              <div className="att2-tool-row">
                <select className="field" value={extraClassId} onChange={(e) => setExtraClassId(e.target.value)} aria-label="Course for extra session">
                  <option value="">Choose a course…</option>
                  {data.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <button className="btn btn-soft btn-sm" onClick={addExtra} disabled={!extraClassId || data.classes.length === 0}><Plus size={14} /> Add session</button>
              </div>

              <div className="att2-tool-sep" />

              <h3>Reschedule a session</h3>
              <div className="att2-tool-col">
                <select className="field" value={resClassId} onChange={(e) => setResClassId(e.target.value)} aria-label="Course to reschedule">
                  <option value="">Choose a course…</option>
                  {data.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {selectedResClass && (
                  <div className="att2-move-dates">
                    <label className="form-field"><span>From</span><input type="date" className="field" value={resFrom} onChange={(e) => setResFrom(e.target.value)} /></label>
                    <label className="form-field"><span>To</span><input type="date" className="field" value={resTo} onChange={(e) => setResTo(e.target.value)} /></label>
                  </div>
                )}
                <button className="btn btn-soft btn-sm" onClick={moveClass} disabled={!resClassId || !resFrom || !resTo || resFrom === resTo}><CalendarClock size={14} /> Move session</button>
              </div>
            </section>
          </aside>
        </div>
      </div>

      {editor?.open && <ClassEditorModal classId={editor.classId} onClose={() => setEditor(null)} />}
    </div>
  );
}
