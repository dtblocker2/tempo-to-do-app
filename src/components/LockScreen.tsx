import { useState, type FormEvent } from 'react';
import { KeyRound, Lock } from 'lucide-react';
import { verifyPin } from '../lib/lock';
import { Logo } from './Logo';

export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || busy) return;
    setBusy(true);
    const ok = await verifyPin(pin.trim());
    setBusy(false);
    if (ok) {
      setError('');
      setPin('');
      onUnlock();
    } else {
      setError('That PIN is not correct. Try again.');
      setPin('');
    }
  };

  return (
    <div className="lock-screen">
      <form className="lock-card panel" onSubmit={submit}>
        <div className="lock-logo"><Logo /></div>
        <span className="lock-icon"><Lock size={22} /></span>
        <h1>Tempo is locked</h1>
        <p>Enter your PIN to open your workspace.</p>
        <label className="lock-field">
          <span>PIN</span>
          <input
            autoFocus
            type="password"
            inputMode="numeric"
            autoComplete="off"
            className="field"
            value={pin}
            onChange={(e) => { setPin(e.target.value); setError(''); }}
            placeholder="••••"
            maxLength={16}
            aria-label="PIN"
          />
        </label>
        {error && <div className="lock-error" role="alert">{error}</div>}
        <button className="btn btn-primary lock-submit" type="submit" disabled={!pin.trim() || busy}>
          <KeyRound size={16} /> {busy ? 'Checking…' : 'Unlock'}
        </button>
        <p className="lock-note">The PIN only locks this screen. It does not encrypt your data. Your tasks, diary entries and backup files stay as plain text on this device. If you forget the PIN, you must clear this site's data to start again, and that deletes your Tempo data.</p>
      </form>
    </div>
  );
}
