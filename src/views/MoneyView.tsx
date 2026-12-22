import { useMemo, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  IndianRupee,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { TransactionType, WishItem } from '../types';
import { dateKey, parseKey, prettyDay } from '../lib/date';
import { useStore } from '../lib/store';
import { downloadFile } from '../lib/theme';

const EXPENSE_CATEGORIES = ['Food', 'Housing', 'Transport', 'Bills', 'Shopping', 'Learning', 'Health', 'Fun', 'Other'];
const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Gift', 'Other'];
const CATEGORY_COLORS: Record<string, string> = {
  Food: '#e5733f',
  Housing: '#4f6ef7',
  Transport: '#0ea5b7',
  Bills: '#8b5cf6',
  Shopping: '#db4b8a',
  Learning: '#d98a12',
  Health: '#0e9f76',
  Fun: '#ef7a6b',
  Salary: '#0e9f76',
  Freelance: '#4f6ef7',
  Gift: '#db4b8a',
  Other: '#64748b',
};

const WISH_ICONS = ['🎯', '🎁', '✈️', '💻', '📱', '🎧', '📚', '🚲', '🏠', '🎸', '📷', '🏋️', '🎮', '👗', '💍', '🐾', '🌱', '☕', '🛒', '💰'];
const WISH_COLORS = ['#4f6ef7', '#ef7a6b', '#0e9f76', '#8b5cf6', '#d98a12', '#db4b8a', '#0ea5b7', '#64748b', '#e5534b', '#16a34a'];

const formatMoney = (value: number): string =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

const parseAmount = (raw: string): number => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

function WishCard({ wish }: { wish: WishItem }) {
  const { allocateToWish, updateWish, deleteWish, addTransaction, notify } = useStore();
  const [amount, setAmount] = useState('');
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(wish.name);
  const [targetDraft, setTargetDraft] = useState(String(wish.target));
  const [noteDraft, setNoteDraft] = useState(wish.note ?? '');
  const [iconDraft, setIconDraft] = useState(wish.icon ?? '');
  const [colorDraft, setColorDraft] = useState(wish.color);

  const pct = wish.target > 0 ? Math.min(100, Math.round((wish.saved / wish.target) * 100)) : 0;
  const remaining = Math.max(0, wish.target - wish.saved);
  const funded = wish.saved >= wish.target;
  const value = parseAmount(amount);

  const allot = (e: FormEvent) => {
    e.preventDefault();
    if (value <= 0) return;
    allocateToWish(wish.id, value);
    setAmount('');
  };

  const withdraw = () => {
    if (value <= 0 || wish.saved <= 0) return;
    allocateToWish(wish.id, -Math.min(value, wish.saved));
    setAmount('');
  };

  const saveEdit = (e: FormEvent) => {
    e.preventDefault();
    const target = parseAmount(targetDraft);
    if (!nameDraft.trim() || target <= 0) return;
    updateWish(wish.id, { name: nameDraft.trim(), target, note: noteDraft.trim(), icon: iconDraft || undefined, color: colorDraft });
    setEditing(false);
    notify('Wish updated', 'success');
  };

  const startEdit = () => {
    setNameDraft(wish.name);
    setTargetDraft(String(wish.target));
    setNoteDraft(wish.note ?? '');
    setIconDraft(wish.icon ?? '');
    setColorDraft(wish.color);
    setEditing(true);
  };

  return (
    <article className={`wish-card ${funded ? 'is-funded' : ''}`} style={{ '--wish-color': wish.color, background: `linear-gradient(150deg, color-mix(in srgb, ${wish.color} 12%, var(--surface)), var(--surface) 78%)` } as React.CSSProperties}>
      {editing ? (
        <form className="wish-edit-form" onSubmit={saveEdit}>
          <input className="field" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="What do you want?" aria-label="Wish name" autoFocus />
          <div className="wish-edit-row">
            <label><span>Target</span><input className="field" type="number" min="1" step="1" value={targetDraft} onChange={(e) => setTargetDraft(e.target.value)} aria-label="Wish target" /></label>
            <label><span>Note</span><input className="field" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Optional note" aria-label="Wish note" /></label>
          </div>
          <div className="wish-custom-row">
            <span>Icon</span>
            <div className="wish-icon-picker">
              <button type="button" className={`wish-icon-opt ${iconDraft === '' ? 'is-active' : ''}`} onClick={() => setIconDraft('')} title="Default icon"><Target size={14} /></button>
              {WISH_ICONS.map((ic) => (
                <button key={ic} type="button" className={`wish-icon-opt ${iconDraft === ic ? 'is-active' : ''}`} onClick={() => setIconDraft(ic)} title={ic}>{ic}</button>
              ))}
            </div>
          </div>
          <div className="wish-custom-row">
            <span>Colour</span>
            <div className="wish-color-picker">
              {WISH_COLORS.map((c) => (
                <button key={c} type="button" className={`wish-color-opt ${colorDraft === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColorDraft(c)} aria-label={`Colour ${c}`} />
              ))}
              <input type="color" className="wish-color-input" value={colorDraft} onChange={(e) => setColorDraft(e.target.value)} aria-label="Custom wish colour" />
            </div>
          </div>
          <div className="wish-edit-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={!nameDraft.trim() || parseAmount(targetDraft) <= 0}>Save</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <div className="wish-head">
            <span className="wish-icon">{wish.icon ? <span className="wish-emoji">{wish.icon}</span> : <Target size={16} />}</span>
            <div className="wish-title">
              <strong>{wish.name}</strong>
              {wish.note && <span>{wish.note}</span>}
            </div>
            <div className="wish-actions">
              <button className="mini-icon-btn" onClick={startEdit} aria-label={`Edit ${wish.name}`} title="Edit wish"><Pencil size={13} /></button>
              <button className="mini-icon-btn" onClick={() => deleteWish(wish.id)} aria-label={`Delete ${wish.name}`} title="Delete wish"><Trash2 size={13} /></button>
            </div>
          </div>

          <div className="wish-progress-row">
            <strong>{formatMoney(wish.saved)}</strong>
            <span>of {formatMoney(wish.target)}</span>
            <em>{pct}%</em>
          </div>
          <div className="wish-bar"><i style={{ width: `${pct}%` }} /></div>
          <div className="wish-meta">
            {funded ? <span className="wish-ready"><Check size={13} /> Ready to buy</span> : <span>{formatMoney(remaining)} left to save</span>}
            <button
              type="button"
              className="btn btn-ghost btn-sm wish-to-expense"
              onClick={() => {
                if (!window.confirm(`Add ${formatMoney(wish.target)} to this month’s expenses for “${wish.name}”?`)) return;
                addTransaction({ type: 'expense', amount: wish.target, category: 'Shopping', date: dateKey(), note: `Wishlist: ${wish.name}` });
                notify(`“${wish.name}” added to expenses`, 'success');
              }}
              title="Turn this wish into a planned expense"
            >
              <IndianRupee size={12} /> Log as expense
            </button>
          </div>

          <form className="wish-save-form" onSubmit={allot}>
            <div className="wish-save-input">
              <span>₹</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount"
                aria-label={`Amount to save for ${wish.name}`}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={value <= 0}><Plus size={14} /> Allot</button>
            {wish.saved > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={withdraw} disabled={value <= 0}>Withdraw</button>
            )}
          </form>
        </>
      )}
    </article>
  );
}

export function MoneyView() {
  const { data, addTransaction, deleteTransaction, addWish, updateBudgets, notify } = useStore();
  const today = dateKey();
  const now = parseKey(today);
  const [monthOffset, setMonthOffset] = useState(0);
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [txOpen, setTxOpen] = useState(false);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [txDate, setTxDate] = useState(today);
  const [txNote, setTxNote] = useState('');
  const [txError, setTxError] = useState('');

  const [wishOpen, setWishOpen] = useState(false);
  const [wishName, setWishName] = useState('');
  const [wishTarget, setWishTarget] = useState('');
  const [wishNote, setWishNote] = useState('');
  const [wishIcon, setWishIcon] = useState('');
  const [wishColor, setWishColor] = useState(WISH_COLORS[0]);

  const viewMonth = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const monthPrefix = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}`;
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(viewMonth);

  const transactions = data.transactions;
  const balance = useMemo(() => transactions.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0), [transactions]);
  const monthTx = useMemo(() => transactions.filter((t) => t.date.startsWith(monthPrefix)), [transactions, monthPrefix]);
  const monthIncome = monthTx.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
  const monthExpense = monthTx.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
  const monthNet = monthIncome - monthExpense;
  const incomeCount = monthTx.filter((t) => t.type === 'income').length;
  const expenseCount = monthTx.filter((t) => t.type === 'expense').length;
  const filteredTx = useMemo(
    () =>
      monthTx
        .filter((t) => typeFilter === 'all' || t.type === typeFilter)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [monthTx, typeFilter],
  );

  const categoryStats = useMemo(() => {
    const map = new Map<string, number>();
    monthTx.filter((t) => t.type === 'expense').forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount));
    return [...map.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  }, [monthTx]);
  const maxCategory = Math.max(1, ...categoryStats.map((c) => c.amount));

  const wishTotalSaved = data.wishlist.reduce((sum, w) => sum + w.saved, 0);
  const wishTotalTarget = data.wishlist.reduce((sum, w) => sum + w.target, 0);
  const freeBalance = balance - wishTotalSaved;
  const activeBudgets = EXPENSE_CATEGORIES.filter((cat) => (data.budgets?.[cat] ?? 0) > 0).length;

  // Money flow for the selected month: start with the balance from before this month.
  const monthFlow = useMemo(() => {
    const opening = transactions
      .filter((t) => t.date < `${monthPrefix}-01`)
      .reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);
    const ordered = [...monthTx].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    const points: { label: string; value: number; kind: 'start' | TransactionType }[] = [{ label: 'Start', value: opening, kind: 'start' }];
    let running = opening;
    ordered.forEach((t, i) => {
      running += t.type === 'income' ? t.amount : -t.amount;
      points.push({ label: String(i + 1), value: running, kind: t.type });
    });
    return points;
  }, [transactions, monthTx, monthPrefix]);
  const flowValues = monthFlow.map((p) => p.value);
  const flowMin = Math.min(...flowValues);
  const flowMax = Math.max(...flowValues);
  const flowPad = Math.max(1, (flowMax - flowMin) * 0.12 || Math.abs(flowMax) * 0.1);
  const flowLow = flowMin - flowPad;
  const flowHigh = flowMax + flowPad;
  const flowW = 320;
  const flowH = 150;
  const flowLeft = 42;
  const flowRight = flowW - 10;
  const flowTop = 12;
  const flowBottom = flowH - 28;
  const flowX = (i: number) => (monthFlow.length <= 1 ? (flowLeft + flowRight) / 2 : flowLeft + (i / (monthFlow.length - 1)) * (flowRight - flowLeft));
  const flowY = (v: number) => flowBottom - ((v - flowLow) / Math.max(1, flowHigh - flowLow)) * (flowBottom - flowTop);
  const flowLine = monthFlow.map((p, i) => `${flowX(i).toFixed(1)},${flowY(p.value).toFixed(1)}`).join(' ');
  const flowArea = `${flowX(0).toFixed(1)},${flowBottom} ${flowLine} ${flowX(monthFlow.length - 1).toFixed(1)},${flowBottom}`;
  const compactMoney = (v: number) => (Math.abs(v) >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : Math.abs(v) >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${Math.round(v)}`);
  const flowGrid = [0, 0.5, 1].map((f) => flowLow + (flowHigh - flowLow) * f);
  const flowChange = (monthFlow[monthFlow.length - 1]?.value ?? 0) - (monthFlow[0]?.value ?? 0);

  const shiftMonth = (delta: number) => setMonthOffset((cur) => Math.min(0, cur + delta));

  const exportCsv = () => {
    const rows: string[][] = [['Date', 'Type', 'Category', 'Amount', 'Note']];
    [...transactions]
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
      .forEach((t) => rows.push([t.date, t.type, t.category, String(t.amount), t.note]));
    const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadFile(`tempo-money-${today}.csv`, csv, 'text/csv');
    notify('Money records exported as a CSV sheet', 'success');
  };

  const openTxForm = () => {
    setTxOpen((v) => !v);
    setTxError('');
    setTxType('expense');
    setTxCategory(EXPENSE_CATEGORIES[0]);
    setTxAmount('');
    setTxNote('');
    setTxDate(monthOffset === 0 ? today : dateKey(viewMonth));
  };

  const switchTxType = (next: TransactionType) => {
    setTxType(next);
    setTxCategory(next === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]);
    setTxError('');
  };

  const submitTx = (e: FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(txAmount);
    if (amount <= 0) {
      setTxError('Enter an amount above zero.');
      return;
    }
    if (!txDate) {
      setTxError('Pick a date.');
      return;
    }
    addTransaction({ type: txType, amount, category: txCategory, date: txDate, note: txNote.trim() || txCategory });
    setTxOpen(false);
    setTxAmount('');
    setTxNote('');
    setTxError('');
  };

  const submitWish = (e: FormEvent) => {
    e.preventDefault();
    const target = parseAmount(wishTarget);
    if (!wishName.trim() || target <= 0) return;
    addWish({ name: wishName.trim(), target, saved: 0, note: wishNote.trim(), icon: wishIcon || undefined, color: wishColor });
    setWishName('');
    setWishTarget('');
    setWishNote('');
    setWishIcon('');
    setWishColor(WISH_COLORS[0]);
    setWishOpen(false);
  };

  return (
    <div className="tool-page money-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Money</h1>
            <p className="page-sub">Income, spending, budgets and wishes in one clear view.</p>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-ghost btn-sm" onClick={exportCsv} title="Export money records as a spreadsheet (CSV)"><Download size={15} /> Export CSV</button>
            <button className="btn btn-primary" onClick={openTxForm}><Plus size={16} /> {txOpen ? 'Close form' : 'Add transaction'}</button>
          </div>
        </div>
      </div>

      <div className="tool-content money-page-content">
        <div className="money-monthbar panel">
          <div className="cal-nav">
            <button className="icon-btn cal-arrow" onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
            <h2 className="cal-range">{monthLabel}</h2>
            <button className="icon-btn cal-arrow" onClick={() => shiftMonth(1)} disabled={monthOffset >= 0} aria-label="Next month"><ChevronRight size={18} /></button>
            {monthOffset !== 0 && <button className="btn btn-ghost btn-sm cal-today-btn" onClick={() => setMonthOffset(0)}>This month</button>}
          </div>
          <div className="money-monthbar-side">
            <span className="money-month-net-label">Net this month</span>
            <strong className={`money-month-net ${monthNet >= 0 ? 'is-up' : 'is-down'}`}>
              {monthNet >= 0 ? '+' : '−'}{formatMoney(Math.abs(monthNet))}
            </strong>
          </div>
        </div>

        <div className="kpi-row money-kpis">
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><Wallet size={19} /></span>
            <div>
              <strong>{formatMoney(balance)}</strong>
              <span>Total balance</span>
              <small>{formatMoney(freeBalance)} free after wishlist allocations</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#e7f7f0', color: '#0e9f76' }}><TrendingUp size={19} /></span>
            <div>
              <strong>{formatMoney(monthIncome)}</strong>
              <span>Income in {monthLabel.split(' ')[0]}</span>
              <small>{incomeCount} {incomeCount === 1 ? 'entry' : 'entries'}</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#fff1e8', color: '#e5733f' }}><TrendingDown size={19} /></span>
            <div>
              <strong>{formatMoney(monthExpense)}</strong>
              <span>Spending in {monthLabel.split(' ')[0]}</span>
              <small>{expenseCount} {expenseCount === 1 ? 'entry' : 'entries'}</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#f1edff', color: '#7c5cff' }}><PiggyBank size={19} /></span>
            <div>
              <strong>{formatMoney(wishTotalSaved)}</strong>
              <span>Saved for wishes</span>
              <small>{data.wishlist.length} {data.wishlist.length === 1 ? 'wish' : 'wishes'} · {formatMoney(wishTotalTarget)} total goal</small>
            </div>
          </div>
        </div>

        {txOpen && (
          <section className="panel money-add-panel">
            <div className="money-panel-head">
              <div>
                <h3>New transaction</h3>
                <p>Add income or an expense to {monthOffset === 0 ? 'this month' : monthLabel}.</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => { setTxOpen(false); setTxError(''); }} aria-label="Close transaction form"><X size={16} /></button>
            </div>
            <form className="money-add-form money-add-form-wide" onSubmit={submitTx}>
              <div className="money-type-switch" role="group" aria-label="Transaction type">
                <button type="button" className={txType === 'expense' ? 'is-active' : ''} onClick={() => switchTxType('expense')}>Expense</button>
                <button type="button" className={txType === 'income' ? 'is-active' : ''} onClick={() => switchTxType('income')}>Income</button>
              </div>
              <div className="money-form-grid">
                <label>
                  <span>Amount</span>
                  <div className="money-amount-field"><b>₹</b><input className="field" type="number" min="0" step="0.01" value={txAmount} onChange={(e) => { setTxAmount(e.target.value); setTxError(''); }} placeholder="0.00" autoFocus aria-label="Amount" /></div>
                </label>
                <label>
                  <span>Category</span>
                  <select className="field" value={txCategory} onChange={(e) => setTxCategory(e.target.value)}>
                    {(txType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label>
                  <span>Date</span>
                  <input className="field" type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} />
                </label>
                <label className="money-note-field">
                  <span>Note</span>
                  <input className="field" value={txNote} onChange={(e) => setTxNote(e.target.value)} placeholder="What was this for?" />
                </label>
              </div>
              {txError && <p className="money-form-error">{txError}</p>}
              <div className="money-form-actions">
                <button type="submit" className="btn btn-primary btn-sm">Save {txType === 'expense' ? 'expense' : 'income'}</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setTxOpen(false); setTxError(''); }}>Cancel</button>
              </div>
            </form>
          </section>
        )}

        <div className="money-insights">
          <section className="panel money-flow-panel">
            <div className="money-panel-head">
              <div>
                <h3>Money graph</h3>
                <p>{monthLabel} · balance after each transaction · starts at {formatMoney(monthFlow[0]?.value ?? 0)} from last month</p>
              </div>
              <span className={`money-flow-change ${flowChange >= 0 ? 'is-up' : 'is-down'}`}>
                {flowChange >= 0 ? '+' : '−'}{formatMoney(Math.abs(flowChange))}
              </span>
            </div>
            <div className="money-flow-chart">
              <svg viewBox={`0 0 ${flowW} ${flowH}`} role="img" aria-label={`Balance through ${monthLabel} by transaction number`}>
                <defs>
                  <linearGradient id="moneyFlowFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {flowGrid.map((v) => (
                  <g key={v}>
                    <line x1={flowLeft} x2={flowRight} y1={flowY(v)} y2={flowY(v)} stroke="var(--border)" strokeDasharray="3 4" />
                    <text x={flowLeft - 5} y={flowY(v) + 3} textAnchor="end" className="money-flow-axis-label">{compactMoney(v)}</text>
                  </g>
                ))}
                <polygon points={flowArea} fill="url(#moneyFlowFill)" />
                <polyline points={flowLine} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
                {monthFlow.map((p, i) => (
                  <g key={`${p.label}-${i}`}>
                    <circle cx={flowX(i)} cy={flowY(p.value)} r={p.kind === 'start' ? 3.2 : 2.6} fill={p.kind === 'expense' ? '#e5733f' : p.kind === 'income' ? '#0e9f76' : 'var(--accent)'}>
                      <title>{`${p.label === 'Start' ? 'Start of month' : `Transaction ${p.label}`}: ${formatMoney(p.value)}`}</title>
                    </circle>
                    {(monthFlow.length <= 12 || i === 0 || i === monthFlow.length - 1 || i % Math.ceil(monthFlow.length / 10) === 0) && (
                      <text x={flowX(i)} y={flowH - 8} textAnchor="middle" className="money-flow-axis-label">{p.label}</text>
                    )}
                  </g>
                ))}
              </svg>
            </div>
            <div className="money-flow-legend">
              <span><i style={{ background: 'var(--accent)' }} /> Start = money left from last month</span>
              <span><i style={{ background: '#0e9f76' }} /> Income</span>
              <span><i style={{ background: '#e5733f' }} /> Expense</span>
            </div>
          </section>

          <section className="panel money-cat-panel">
            <div className="money-panel-head">
              <div>
                <h3>Spending by category</h3>
                <p>{monthLabel} · {formatMoney(monthExpense)} total</p>
              </div>
            </div>
            {categoryStats.length === 0 ? (
              <div className="money-empty">
                <IndianRupee size={22} />
                <p>No spending recorded in this month yet.</p>
                <span>Add an expense to see where your money goes.</span>
              </div>
            ) : (
              <div className="money-cat-list">
                {categoryStats.map(({ category, amount }) => {
                  const color = CATEGORY_COLORS[category] ?? '#64748b';
                  return (
                    <div key={category} className="money-cat-row">
                      <span className="money-cat-name"><i style={{ background: color }} /> {category}</span>
                      <div className="money-cat-bar"><i style={{ width: `${Math.max(4, (amount / maxCategory) * 100)}%`, background: color }} /></div>
                      <strong>{formatMoney(amount)}</strong>
                      <em>{monthExpense > 0 ? Math.round((amount / monthExpense) * 100) : 0}%</em>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <section className="panel money-tx-panel">
          <div className="money-panel-head">
            <div>
              <h3><CalendarDays size={15} /> Transactions</h3>
              <p>{monthLabel} · {filteredTx.length} shown</p>
            </div>
            <div className="segmented money-filter" role="group" aria-label="Filter transactions">
              {(['all', 'expense', 'income'] as const).map((f) => (
                <button key={f} className={typeFilter === f ? 'is-active' : ''} onClick={() => setTypeFilter(f)}>
                  {f === 'all' ? 'All' : f === 'expense' ? 'Expense' : 'Income'}
                </button>
              ))}
            </div>
          </div>

          {filteredTx.length === 0 ? (
            <div className="money-empty">
              <IndianRupee size={22} />
              <p>No {typeFilter === 'all' ? 'transactions' : typeFilter + 's'} in {monthLabel}.</p>
              <span>Add one to start tracking this month.</span>
            </div>
          ) : (
            <ul className="tx-list">
              {filteredTx.map((tx) => {
                const color = CATEGORY_COLORS[tx.category] ?? '#64748b';
                return (
                  <li key={tx.id} className="tx-row">
                    <span className="tx-icon" style={{ background: `${color}1c`, color }}>{tx.category.slice(0, 1)}</span>
                    <div className="tx-main">
                      <strong>{tx.note || tx.category}</strong>
                      <span>{tx.category} · {prettyDay(tx.date)}</span>
                    </div>
                    <strong className={`tx-amount ${tx.type === 'income' ? 'is-income' : ''}`}>
                      {tx.type === 'income' ? '+' : '−'}{formatMoney(tx.amount)}
                    </strong>
                    <button className="icon-btn tx-delete" onClick={() => deleteTransaction(tx.id)} aria-label={`Delete transaction ${tx.note || tx.category}`} title="Delete transaction"><Trash2 size={14} /></button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="money-bottom">
          <section className="panel money-budget-panel">
            <div className="money-panel-head">
              <div>
                <h3><Wallet size={15} /> Monthly budgets</h3>
                <p>{activeBudgets > 0 ? `${activeBudgets} ${activeBudgets === 1 ? 'limit' : 'limits'} set for ${monthLabel}` : 'Set a spending limit for each category. Bars turn red when you pass the limit.'}</p>
              </div>
            </div>
            <div className="budget-list">
              {EXPENSE_CATEGORIES.map((cat) => {
                const limit = data.budgets?.[cat] ?? 0;
                const spent = categoryStats.find((c) => c.category === cat)?.amount ?? 0;
                const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
                const over = limit > 0 && spent > limit;
                return (
                  <div key={cat} className={`budget-row ${over ? 'is-over' : ''} ${limit > 0 ? 'has-limit' : ''}`}>
                    <div className="budget-top">
                      <strong><i style={{ background: CATEGORY_COLORS[cat] ?? '#64748b' }} />{cat}</strong>
                      <span>{formatMoney(spent)}{limit > 0 ? ` of ${formatMoney(limit)}` : ''}</span>
                    </div>
                    {limit > 0 && <div className="budget-bar"><i style={{ width: `${Math.max(3, pct)}%`, background: over ? '#e5534b' : CATEGORY_COLORS[cat] ?? '#64748b' }} /></div>}
                    {over && <em className="budget-over">Over by {formatMoney(spent - limit)}</em>}
                    <label className="budget-input">
                      <span>Limit</span>
                      <input
                        className="field"
                        type="number"
                        min="0"
                        step="1"
                        value={limit > 0 ? limit : ''}
                        placeholder="No limit"
                        aria-label={`Monthly budget for ${cat}`}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          updateBudgets({ [cat]: Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0 });
                        }}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel money-wish-panel">
            <div className="money-panel-head">
              <div>
                <h3><PiggyBank size={15} /> Wishlist</h3>
                <p>{data.wishlist.length === 0 ? 'Set a goal and save toward it.' : `${formatMoney(wishTotalSaved)} saved of ${formatMoney(wishTotalTarget)} across ${data.wishlist.length} ${data.wishlist.length === 1 ? 'wish' : 'wishes'}`}</p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setWishOpen((v) => !v)}>
                {wishOpen ? <X size={14} /> : <Plus size={14} />} {wishOpen ? 'Close' : 'Add wish'}
              </button>
            </div>

            {wishOpen && (
              <form className="wish-new-form" onSubmit={submitWish}>
                <input autoFocus className="field" value={wishName} onChange={(e) => setWishName(e.target.value)} placeholder="What do you want to buy?" aria-label="New wish name" />
                <div className="wish-edit-row">
                  <label><span>Target</span><input className="field" type="number" min="1" step="1" value={wishTarget} onChange={(e) => setWishTarget(e.target.value)} placeholder="0" aria-label="New wish target" /></label>
                  <label><span>Note</span><input className="field" value={wishNote} onChange={(e) => setWishNote(e.target.value)} placeholder="Optional note" aria-label="New wish note" /></label>
                </div>
                <div className="wish-custom-row">
                  <span>Icon</span>
                  <div className="wish-icon-picker">
                    <button type="button" className={`wish-icon-opt ${wishIcon === '' ? 'is-active' : ''}`} onClick={() => setWishIcon('')} title="Default icon"><Target size={14} /></button>
                    {WISH_ICONS.map((ic) => (
                      <button key={ic} type="button" className={`wish-icon-opt ${wishIcon === ic ? 'is-active' : ''}`} onClick={() => setWishIcon(ic)} title={ic}>{ic}</button>
                    ))}
                  </div>
                </div>
                <div className="wish-custom-row">
                  <span>Colour</span>
                  <div className="wish-color-picker">
                    {WISH_COLORS.map((c) => (
                      <button key={c} type="button" className={`wish-color-opt ${wishColor === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setWishColor(c)} aria-label={`Colour ${c}`} />
                    ))}
                    <input type="color" className="wish-color-input" value={wishColor} onChange={(e) => setWishColor(e.target.value)} aria-label="Custom wish colour" />
                  </div>
                </div>
                <div className="wish-edit-actions">
                  <button type="submit" className="btn btn-primary btn-sm" disabled={!wishName.trim() || parseAmount(wishTarget) <= 0}>Add wish</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWishOpen(false)}>Cancel</button>
                </div>
              </form>
            )}

            {data.wishlist.length === 0 ? (
              <div className="money-empty">
                <PiggyBank size={22} />
                <p>Your wishlist is empty.</p>
                <span>Add something you want to save for.</span>
              </div>
            ) : (
              <div className="wish-list">
                {data.wishlist.map((wish) => <WishCard key={wish.id} wish={wish} />)}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
