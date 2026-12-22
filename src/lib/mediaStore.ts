import type { AppData } from '../types';

/**
 * Device file store for large diary media.
 *
 * Pictures, drawings, attachments, backgrounds and imported fonts are kept in
 * IndexedDB (much larger than the 5 MB localStorage area). The workspace save
 * and the automatic local backups keep only short links like `tempo-media:<id>`.
 * Before data reaches the UI, `hydrateMedia` swaps the links back to the real
 * data URLs, so every view keeps working without changes.
 */

export type MediaKind = 'image' | 'drawing' | 'attachment' | 'font';
export const MEDIA_PREFIX = 'tempo-media:';
/** Small localStorage area that browsers give each site (counted in characters). */
export const LOCAL_STORAGE_LIMIT = 5 * 1024 * 1024;
const BACKUP_STORAGE_KEY = 'tempo.backups.v1';
const DB_NAME = 'tempo-media';
const STORE = 'media';
const DB_VERSION = 1;

export interface MediaRecord {
  id: string;
  kind: MediaKind;
  name: string;
  dataUrl: string;
  bytes: number;
  at: number;
}

export interface MediaKindStats {
  count: number;
  bytes: number;
}

export interface MediaStats {
  count: number;
  bytes: number;
  byKind: Record<MediaKind, MediaKindStats>;
}

export interface StorageInfo {
  local: { bytes: number; limit: number; keys: { key: string; bytes: number }[] };
  media: MediaStats;
  /** Whole site storage estimate from the browser, when it is available. */
  quota?: number;
  usage?: number;
}

/** Fields in the workspace that can hold a data URL. Task-list backgrounds are CSS names, so they are left alone. */
const MEDIA_KEYS = new Set(['dataUrl', 'thumb', 'drawing', 'background', 'photo', 'avatar']);

const memory = new Map<string, string>();
const persisted = new Set<string>();
const idCache = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function getAllRecords(): Promise<MediaRecord[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    return await new Promise<MediaRecord[]>((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(((req.result ?? []) as MediaRecord[]).filter((r) => r && typeof r.id === 'string' && typeof r.dataUrl === 'string'));
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

function idFor(value: string): string {
  const cached = idCache.get(value);
  if (cached) return cached;
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 16777619) >>> 0;
    h2 = (Math.imul(h2, 31) + code) >>> 0;
  }
  const id = `m-${value.length.toString(36)}-${h1.toString(16)}-${h2.toString(16)}`;
  idCache.set(value, id);
  return id;
}

function kindForPath(path: string): MediaKind {
  if (path.includes('diaryFonts[')) return 'font';
  if (path.includes('.canvas') || path.includes('.drawing') || path.endsWith('.background') || path.includes('.background')) return 'drawing';
  if (path.includes('attachments[') || path.includes('diaryFiles[')) return 'attachment';
  return 'image';
}

/** Walk the workspace, visiting only strings stored under media keys. */
function walk(value: unknown, path: string, fn: (v: string, path: string) => string): { value: unknown; changed: boolean } {
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item, i) => {
      const res = walk(item, `${path}[${i}]`, fn);
      if (res.changed) changed = true;
      return res.value;
    });
    return { value: changed ? out : value, changed };
  }
  if (value && typeof value === 'object') {
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const childPath = path ? `${path}.${key}` : key;
      if (typeof child === 'string' && MEDIA_KEYS.has(key)) {
        const next = fn(child, childPath);
        if (next !== child) changed = true;
        out[key] = next;
      } else {
        const res = walk(child, childPath, fn);
        if (res.changed) changed = true;
        out[key] = res.value;
      }
    }
    return { value: changed ? out : value, changed };
  }
  return { value, changed: false };
}

/** True when any saved field still holds a `tempo-media:` link. */
export function hasMediaRefs(value: unknown): boolean {
  if (typeof value === 'string') return value.startsWith(MEDIA_PREFIX);
  if (Array.isArray(value)) return value.some(hasMediaRefs);
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (typeof child === 'string' && !MEDIA_KEYS.has(key)) continue;
      if (hasMediaRefs(child)) return true;
    }
  }
  return false;
}

/** Replace every inline data URL with a short link and list the files that must be stored on the device. */
export function stripMediaData(data: AppData): { clean: AppData; records: MediaRecord[] } {
  const records: MediaRecord[] = [];
  const queued = new Set<string>();
  const result = walk(data, '', (value, path) => {
    if (!value.startsWith('data:')) return value;
    const id = idFor(value);
    if (!memory.has(id) && !persisted.has(id) && !queued.has(id)) {
      queued.add(id);
      const kind = kindForPath(path);
      records.push({ id, kind, name: kind, dataUrl: value, bytes: value.length, at: Date.now() });
    }
    return `${MEDIA_PREFIX}${id}`;
  });
  if (!result.changed) return { clean: data, records: [] };
  return { clean: result.value as AppData, records };
}

/** Save media records to IndexedDB. Returns false when device storage refuses the files. */
export async function persistMediaRecords(records: MediaRecord[]): Promise<boolean> {
  if (records.length === 0) return true;
  const db = await openDb();
  if (!db) return false;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const record of records) store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    for (const record of records) {
      persisted.add(record.id);
      memory.set(record.id, record.dataUrl);
    }
    return true;
  } catch {
    return false;
  }
}

/** Swap `tempo-media:` links back to real data URLs for the running app. */
export async function hydrateMedia(data: AppData): Promise<AppData> {
  if (!hasMediaRefs(data)) return data;
  const all = await getAllRecords();
  for (const record of all) {
    if (!memory.has(record.id)) memory.set(record.id, record.dataUrl);
  }
  const result = walk(data, '', (value) => {
    if (!value.startsWith(MEDIA_PREFIX)) return value;
    const id = value.slice(MEDIA_PREFIX.length);
    const found = memory.get(id);
    return found ?? value;
  });
  return result.changed ? (result.value as AppData) : data;
}

export async function getMediaStats(): Promise<MediaStats> {
  const all = await getAllRecords();
  const byKind: Record<MediaKind, MediaKindStats> = {
    image: { count: 0, bytes: 0 },
    drawing: { count: 0, bytes: 0 },
    attachment: { count: 0, bytes: 0 },
    font: { count: 0, bytes: 0 },
  };
  let bytes = 0;
  for (const record of all) {
    const kind: MediaKind = record.kind && record.kind in byKind ? record.kind : 'image';
    const size = typeof record.bytes === 'number' && record.bytes > 0 ? record.bytes : record.dataUrl.length;
    byKind[kind].count += 1;
    byKind[kind].bytes += size;
    bytes += size;
  }
  return { count: all.length, bytes, byKind };
}

/** Size of every saved key in the small localStorage area. */
export function localStorageStats(): { bytes: number; keys: { key: string; bytes: number }[] } {
  const keys: { key: string; bytes: number }[] = [];
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      const size = key.length + (localStorage.getItem(key)?.length ?? 0);
      bytes += size;
      keys.push({ key, bytes: size });
    }
  } catch {
    // Storage may be blocked in private mode.
  }
  keys.sort((a, b) => b.bytes - a.bytes);
  return { bytes, keys };
}

/** Everything the storage meter needs: localStorage use, device files and browser quota. */
export async function measureStorage(): Promise<StorageInfo> {
  const local = localStorageStats();
  const media = await getMediaStats();
  let quota: number | undefined;
  let usage: number | undefined;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const estimate = await navigator.storage.estimate();
      quota = typeof estimate.quota === 'number' ? estimate.quota : undefined;
      usage = typeof estimate.usage === 'number' ? estimate.usage : undefined;
    }
  } catch {
    // The browser may not report a quota.
  }
  return { local: { ...local, limit: LOCAL_STORAGE_LIMIT }, media, quota, usage };
}

/** All `tempo-media:` ids found in a value or in a saved JSON string. */
export function mediaRefsIn(value: unknown): Set<string> {
  const ids = new Set<string>();
  try {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    const re = /tempo-media:([a-z0-9-]+)/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text))) ids.add(match[1]);
  } catch {
    // ignore values that cannot be turned into text
  }
  return ids;
}

/**
 * Remove device files that are no longer used by the workspace or by an
 * on-device backup. Media from deleted diary entries is freed here.
 */
export async function pruneUnusedMedia(data: AppData): Promise<{ removed: number; freed: number }> {
  const keep = mediaRefsIn(stripMediaData(data).clean);
  try {
    const backups = localStorage.getItem(BACKUP_STORAGE_KEY);
    if (backups) for (const id of mediaRefsIn(backups)) keep.add(id);
  } catch {
    // If backups cannot be read, keep the files. They are small compared with lost pictures.
    return { removed: 0, freed: 0 };
  }
  const all = await getAllRecords();
  const drop = all.filter((record) => !keep.has(record.id));
  if (drop.length === 0) return { removed: 0, freed: 0 };
  const db = await openDb();
  if (!db) return { removed: 0, freed: 0 };
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const record of drop) store.delete(record.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    return { removed: 0, freed: 0 };
  }
  let freed = 0;
  for (const record of drop) {
    freed += record.bytes;
    memory.delete(record.id);
    persisted.delete(record.id);
  }
  return { removed: drop.length, freed };
}

/**
 * Move inline media from older on-device backups into device files and rewrite
 * those backups with links. Media stays usable when an old backup is restored.
 */
export async function migrateLocalBackups(): Promise<void> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(BACKUP_STORAGE_KEY);
  } catch {
    return;
  }
  if (!raw || !raw.includes('data:')) return;
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(list)) return;
  const records: MediaRecord[] = [];
  let changed = false;
  const next = list.map((entry) => {
    if (!entry || typeof entry !== 'object' || !(entry as { data?: unknown }).data) return entry;
    const old = entry as { data: AppData };
    const stripped = stripMediaData(old.data);
    if (stripped.records.length === 0 && stripped.clean === old.data) return entry;
    changed = true;
    records.push(...stripped.records);
    try {
      return { ...old, data: stripped.clean, size: JSON.stringify(stripped.clean).length };
    } catch {
      return old;
    }
  });
  if (!changed) return;
  const unique = new Map(records.map((record) => [record.id, record]));
  const ok = await persistMediaRecords([...unique.values()]);
  if (!ok) return;
  try {
    localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Keep the old backups when the rewrite does not fit.
  }
}
