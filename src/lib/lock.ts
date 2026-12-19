const LOCK_KEY = 'tempo.lock.v1';
const UNLOCK_KEY = 'tempo.unlocked.v1';

interface LockRecord {
  hash: string;
  salt: string;
}

function fallbackHash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

async function hash(text: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(text);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Fall through to the simple hash when SubtleCrypto is not available (for example on plain http).
  }
  return fallbackHash(text);
}

function readLock(): LockRecord | null {
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LockRecord>;
    if (typeof parsed.hash === 'string' && typeof parsed.salt === 'string') return { hash: parsed.hash, salt: parsed.salt };
  } catch {
    // ignore
  }
  return null;
}

export const hasPin = (): boolean => readLock() !== null;

export async function setPin(pin: string): Promise<void> {
  const salt = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const value = await hash(`${salt}:${pin}`);
  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify({ hash: value, salt } satisfies LockRecord));
  } catch {
    // ignore
  }
}

export function removePin(): void {
  try {
    localStorage.removeItem(LOCK_KEY);
  } catch {
    // ignore
  }
}

export async function verifyPin(pin: string): Promise<boolean> {
  const lock = readLock();
  if (!lock) return true;
  const value = await hash(`${lock.salt}:${pin}`);
  return value === lock.hash;
}

export const isUnlocked = (): boolean => {
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
};

export const markUnlocked = (): void => {
  try {
    sessionStorage.setItem(UNLOCK_KEY, '1');
  } catch {
    // ignore
  }
};

export const clearUnlocked = (): void => {
  try {
    sessionStorage.removeItem(UNLOCK_KEY);
  } catch {
    // ignore
  }
};

/** Lock the workspace now and tell the app shell to show the lock screen. */
export const lockNow = (): void => {
  clearUnlocked();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('tempo-lock'));
};
