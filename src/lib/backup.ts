import type { AppData } from '../types';

/**
 * Backup helpers. A full backup is a small JSON envelope that can be shared to
 * a cloud drive (Google Drive, OneDrive and so on) from the Android share sheet.
 * Automatic backups stay on the device in a separate storage slot.
 */

export const BACKUP_KEY = 'tempo.backups.v1';
export const BACKUP_META_KEY = 'tempo.backups.meta';
const MAX_LOCAL_BACKUPS = 3;
const MIN_GAP_MS = 12 * 60 * 60 * 1000;
const MAX_BACKUP_BYTES = 1_800_000;

export interface BackupEnvelope {
  app: 'tempo';
  kind: 'backup';
  exportedAt: string;
  version: number;
  data: AppData;
}

export interface LocalBackup {
  id: string;
  at: number;
  size: number;
  /** Counts for the restore list. */
  tasks: number;
  diaries: number;
  data: AppData;
}

export function buildBackup(data: AppData, now = new Date()): BackupEnvelope {
  return { app: 'tempo', kind: 'backup', exportedAt: now.toISOString(), version: data.version, data };
}

/** Read a backup file, or a plain exported Tempo data file. */
export function parseBackup(raw: unknown): AppData | null {
  try {
    const obj = raw as Partial<BackupEnvelope> & Partial<AppData>;
    if (!obj || typeof obj !== 'object') return null;
    const data = obj.kind === 'backup' && obj.data ? obj.data : (obj as Partial<AppData>);
    // Plain exports and backups both contain the workspace.
    if (!Array.isArray(data.tasks) || !Array.isArray(data.lists) || data.lists.length === 0) return null;
    return data as AppData;
  } catch {
    return null;
  }
}

function readList(): LocalBackup[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((b): b is LocalBackup => !!b && typeof b === 'object' && typeof (b as LocalBackup).id === 'string' && !!(b as LocalBackup).data);
  } catch {
    return [];
  }
}

function writeList(list: LocalBackup[]): boolean {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(list));
    return true;
  } catch {
    // Storage is full. Try again with fewer backups.
    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify(list.slice(0, 1)));
      return true;
    } catch {
      return false;
    }
  }
}

export function listBackups(): LocalBackup[] {
  return readList().sort((a, b) => b.at - a.at);
}

export function lastBackupAt(): number {
  try {
    return Number(localStorage.getItem(BACKUP_META_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function markBackup(at: number) {
  try {
    localStorage.setItem(BACKUP_META_KEY, String(at));
  } catch {
    // ignore
  }
}

/** Save one on-device backup and keep the newest few. */
export function saveLocalBackup(data: AppData, now = new Date()): LocalBackup | null {
  let json = '';
  try {
    json = JSON.stringify(data);
  } catch {
    return null;
  }
  if (json.length > MAX_BACKUP_BYTES) return null;
  const entry: LocalBackup = {
    id: `backup-${now.getTime()}`,
    at: now.getTime(),
    size: json.length,
    tasks: data.tasks.length,
    diaries: data.diaries.length,
    data,
  };
  const list = [entry, ...readList().filter((b) => b.id !== entry.id)].slice(0, MAX_LOCAL_BACKUPS);
  if (!writeList(list)) return null;
  markBackup(entry.at);
  return entry;
}

/**
 * Called after data changes. Makes at most one automatic backup every 12 hours,
 * and only when the data is not too large for device storage.
 */
export function maybeAutoBackup(data: AppData, now = new Date()): LocalBackup | null {
  if (now.getTime() - lastBackupAt() < MIN_GAP_MS) return null;
  return saveLocalBackup(data, now);
}

export function deleteBackup(id: string): void {
  writeList(readList().filter((b) => b.id !== id));
}

export function formatBackupSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1000) return `${Math.round(bytes / 1000)} KB`;
  return `${bytes} B`;
}
