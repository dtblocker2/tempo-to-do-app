import { useMemo, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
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

const formatMoney = (value: number): string =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

const parseAmount = (raw: string): number => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

function WishCard({ wish }: { wish: WishItem }) {
  const { allocateToWish, updateWish, deleteWish, notify } = useStore();
  const [amount, setAmount] = useState('');
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(wish.name);
  const [targetDraft, setTargetDraft] = useState(String(wish.target));
  const [noteDraft, setNoteDraft] = useState(wish.note ?? '');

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
    updateWish(wish.id, { name: nameDraft.trim(), target, note: noteDraft.trim() });
    setEditing(false);
    notify('Wish updated', 'success');
  };

  const startEdit = () => {
    setNameDraft(wish.name);
    setTargetDraft(String(wish.target));
    setNoteDraft(wish.note ?? '');
    setEditing(true);
  };

  return (
    <article className={`wish-card ${funded ? 'is-funded' : ''}`} style={{ '--wish-color': wish.color } as React.CSSProperties}>
      {editing ? (
        <form className="wish-edit-form" onSubmit={saveEdit}>
          <input className="field" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="What do you want?" aria-label="Wish name" autoFocus />
          <div className="wish-edit-row">
            <label><span>Target</span><input className="field" type="number" min="1" step="1" value={targetDraft} onChange={(e) => setTargetDraft(e.target.value)} aria-label="Wish target" /></label>
            <label><span>Note</span><input className="field" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Optional note" aria-label="Wish note" /></label>
          </div>
          <div className="wish-edit-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={!nameDraft.trim() || parseAmount(targetDraft) <= 0}>Save</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <div className="wish-head">
            <span className="wish-icon"><Target size={16} /></span>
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
  const { data, addTransaction, deleteTransaction, addWish } = useStore();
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

  const viewMonth = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const monthPrefix = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}`;
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(viewMonth);

  const transactions = data.transactions;
  const balance = useMemo(() => transactions.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0), [transactions]);
  const monthTx = useMemo(() => transactions.filter((t) => t.date.startsWith(monthPrefix)), [transactions, monthPrefix]);
  const monthIncome = monthTx.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
  const monthExpense = monthTx.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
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

  const shiftMonth = (delta: number) => setMonthOffset((cur) => Math.min(0, cur + delta));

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
    addWish({ name: wishName.trim(), target, saved: 0, note: wishNote.trim() });
    setWishName('');
    setWishTarget('');
    setWishNote('');
    setWishOpen(false);
  };

  return (
    <div className="tool-page money-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Money</h1>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={openTxForm}><Plus size={16} /> Add transaction</button>
          </div>
        </div>
      </div>

      <div className="tool-content">
        <div className="money-toolbar">
          <div className="cal-nav">
            <button className="icon-btn cal-arrow" onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
            <h2 className="cal-range">{monthLabel}</h2>
            <button className="icon-btn cal-arrow" onClick={() => shiftMonth(1)} disabled={monthOffset >= 0} aria-label="Next month"><ChevronRight size={18} /></button>
            {monthOffset !== 0 && <button className="btn btn-ghost btn-sm cal-today-btn" onClick={() => setMonthOffset(0)}>This month</button>}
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
              <small>{monthTx.filter((t) => t.type === 'income').length} {monthTx.filter((t) => t.type === 'income').length === 1 ? 'entry' : 'entries'}</small>
            </div>
          </div>
          <div className="kpi-card panel">
            <span className="kpi-icon" style={{ background: '#fff1e8', color: '#e5733f' }}><TrendingDown size={19} /></span>
            <div>
              <strong>{formatMoney(monthExpense)}</strong>
              <span>Spending in {monthLabel.split(' ')[0]}</span>
              <small>{monthTx.filter((t) => t.type === 'expense').length} {monthTx.filter((t) => t.type === 'expense').length === 1 ? 'entry' : 'entries'}</small>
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

        <div className="money-layout">
          <div className="money-main">
            <section className="panel money-tx-panel">
              <div className="money-panel-head">
                <div>
                  <h3>Transactions</h3>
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

              {txOpen && (
                <form className="money-add-form" onSubmit={submitTx}>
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
              )}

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

            <section className="panel money-cat-panel">
              <div className="money-panel-head">
                <div>
                  <h3>Spending by category</h3>
                  <p>{monthLabel} · {formatMoney(monthExpense)} total</p>
                </div>
              </div>
              {categoryStats.length === 0 ? (
                <p className="side-empty">No spending recorded in this month yet.</p>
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

          <aside className="money-side">
            <section className="panel money-wish-panel">
              <div className="money-panel-head">
                <div>
                  <h3>Wishlist</h3>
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
          </aside>
        </div>
      </div>
    </div>
  );
}
