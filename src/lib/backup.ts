import type { AppData } from '../types';
import { APP_VERSION } from './seed';
import { stripMediaData } from './mediaStore';

/**
 * Backup helpers. A full backup is a small JSON envelope that can be shared to
 * a cloud drive (Google Drive, OneDrive and so on) from the Android share sheet.
 * Automatic backups stay on the device in a separate storage slot.
 */

export const BACKUP_KEY = 'tempo.backups.v1';
export const BACKUP_META_KEY = 'tempo.backups.meta';
const EXPORT_META_KEY = 'tempo.backup.exportedAt';
const FILE_META_KEY = 'tempo.backup.fileAt';
const FIRST_SEEN_KEY = 'tempo.firstSeenAt';
const DISMISS_KEY = 'tempo.backup.remindDismissedOn';
const MAX_LOCAL_BACKUPS = 3;
const MIN_GAP_MS = 12 * 60 * 60 * 1000;
const MAX_BACKUP_BYTES = 1_800_000;
/** Ask for a backup file again after this many days. */
export const EXPORT_REMINDER_DAYS = 7;
/** Write the automatic backup file at most once a day. */
export const FILE_BACKUP_GAP_MS = 24 * 60 * 60 * 1000;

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
  /** Why this copy was made. Conflict copies were saved before cloud sync replaced local edits. */
  reason?: 'auto' | 'conflict' | 'manual';
  data: AppData;
}

export function buildBackup(data: AppData, now = new Date()): BackupEnvelope {
  return { app: 'tempo', kind: 'backup', exportedAt: now.toISOString(), version: data.version, data };
}

export type BackupReadResult =
  | { status: 'ok'; data: AppData }
  | { status: 'too-new'; version: number }
  | { status: 'invalid' };

/**
 * Read a backup file, or a plain exported Tempo data file, with a version check.
 * A backup from a newer Tempo is refused, so a half-understood file never
 * replaces your data.
 */
export function readBackup(raw: unknown, currentVersion = APP_VERSION): BackupReadResult {
  try {
    const obj = raw as (Partial<BackupEnvelope> & Partial<AppData> & { version?: unknown }) | null;
    if (!obj || typeof obj !== 'object') return { status: 'invalid' };
    const isEnvelope = (obj.kind === 'backup' || obj.kind === 'sync') && !!obj.data;
    const data = (isEnvelope ? obj.data : obj) as Partial<AppData> & { version?: unknown };
    if (!data || typeof data !== 'object') return { status: 'invalid' };
    const versions = [obj.version, data.version].filter((v): v is number => typeof v === 'number');
    if (versions.length > 0 && Math.max(...versions) > currentVersion) {
      return { status: 'too-new', version: Math.max(...versions) };
    }
    // Plain exports and backups both contain the workspace.
    if (!Array.isArray(data.tasks) || !Array.isArray(data.lists) || data.lists.length === 0) return { status: 'invalid' };
    if (data.lists.some((l) => !l || typeof l.id !== 'string' || typeof l.name !== 'string')) return { status: 'invalid' };
    if (data.tasks.some((t) => !t || typeof t.id !== 'string' || typeof t.title !== 'string')) return { status: 'invalid' };
    return { status: 'ok', data: data as AppData };
  } catch {
    return { status: 'invalid' };
  }
}

/** Read a backup file, or a plain exported Tempo data file. */
export function parseBackup(raw: unknown, currentVersion = APP_VERSION): AppData | null {
  const result = readBackup(raw, currentVersion);
  return result.status === 'ok' ? result.data : null;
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

function stripBackupTrash(entry: LocalBackup): LocalBackup {
  if (!entry.data.trash || entry.data.trash.length === 0) return entry;
  const data: AppData = { ...entry.data, trash: [] };
  let size = entry.size;
  try {
    size = JSON.stringify(data).length;
  } catch {
    // keep the old size when it cannot be measured
  }
  return { ...entry, size, data };
}

function writeList(list: LocalBackup[]): LocalBackup[] | null {
  const newest = list[0];
  const attempts: LocalBackup[][] = [list, list.slice(0, 1)];
  // Storage can be full. Retry with only the newest copy and then without Trash,
  // so the current workspace is still saved.
  if (newest) attempts.push([stripBackupTrash(newest)]);
  for (const attempt of attempts) {
    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify(attempt));
      return attempt;
    } catch {
      // try the next, smaller shape
    }
  }
  return null;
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
export function saveLocalBackup(data: AppData, now = new Date(), reason?: LocalBackup['reason']): LocalBackup | null {
  // Large diary media stays in device files. The local backup keeps only links.
  let payload = stripMediaData(data).clean;
  let json = '';
  try {
    json = JSON.stringify(payload);
  } catch {
    return null;
  }
  if (json.length > MAX_BACKUP_BYTES && payload.trash && payload.trash.length > 0) {
    payload = { ...payload, trash: [] };
    try {
      json = JSON.stringify(payload);
    } catch {
      return null;
    }
  }
  if (json.length > MAX_BACKUP_BYTES) return null;
  const entry: LocalBackup = {
    id: `backup-${now.getTime()}`,
    at: now.getTime(),
    size: json.length,
    tasks: payload.tasks.length,
    diaries: payload.diaries.length,
    ...(reason ? { reason } : {}),
    data: payload,
  };
  const list = [entry, ...readList().filter((b) => b.id !== entry.id)].slice(0, MAX_LOCAL_BACKUPS);
  const stored = writeList(list);
  if (!stored) return null;
  const saved = stored.find((b) => b.id === entry.id) ?? entry;
  markBackup(saved.at);
  return saved;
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

// ---------------------------------------------------------------------------
// Backup file reminder and automatic backup file
// ---------------------------------------------------------------------------

const readNumber = (key: string): number => {
  try {
    return Number(localStorage.getItem(key) || 0) || 0;
  } catch {
    return 0;
  }
};

const writeNumber = (key: string, at: number) => {
  try {
    localStorage.setItem(key, String(at));
  } catch {
    // ignore storage errors
  }
};

/** When the user last saved a backup file outside the app. */
export function lastExportedAt(): number {
  return readNumber(EXPORT_META_KEY);
}

export function markExported(at = Date.now()): void {
  writeNumber(EXPORT_META_KEY, at);
}

/** When Tempo last wrote the automatic backup file (Android only). */
export function lastFileBackupAt(): number {
  return readNumber(FILE_META_KEY);
}

export function markFileBackup(at = Date.now()): void {
  writeNumber(FILE_META_KEY, at);
}

/** True when the automatic backup file is due again. */
export function fileBackupDue(now = Date.now()): boolean {
  const last = lastFileBackupAt();
  return last === 0 || now - last >= FILE_BACKUP_GAP_MS;
}

/** First day this browser or phone opened Tempo. New users get a grace period. */
function firstSeenAt(): number {
  try {
    const saved = Number(localStorage.getItem(FIRST_SEEN_KEY) || 0);
    if (saved > 0) return saved;
    const now = Date.now();
    localStorage.setItem(FIRST_SEEN_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

/** Days since the last backup file, counted from first use when none exists. */
export function exportAgeDays(now = Date.now()): number {
  const last = lastExportedAt();
  const since = last > 0 ? last : firstSeenAt();
  return Math.max(0, Math.floor((now - since) / (24 * 60 * 60 * 1000)));
}

/** True when it is time to remind the user to save a backup file outside the phone. */
export function exportOverdue(now = Date.now()): boolean {
  const last = lastExportedAt();
  const since = last > 0 ? last : firstSeenAt();
  return now - since >= EXPORT_REMINDER_DAYS * 24 * 60 * 60 * 1000;
}

/** Hide the Today reminder for the rest of the day. */
export function hideExportReminder(now = new Date()): void {
  try {
    localStorage.setItem(DISMISS_KEY, now.toDateString());
  } catch {
    // ignore
  }
}

export function exportReminderDismissed(now = new Date()): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === now.toDateString();
  } catch {
    return false;
  }
}

export function formatBackupSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1000) return `${Math.round(bytes / 1000)} KB`;
  return `${bytes} B`;
}
