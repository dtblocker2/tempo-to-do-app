import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { AppData } from '../types';
import { readBackup, saveLocalBackup } from './backup';

/**
 * Optional cloud sync over WebDAV. Tempo keeps one file, tempo-sync.json, in a
 * folder the user owns (for example a Nextcloud or Koofr folder). Only remote
 * changes decide the direction: a changed cloud file is pulled and never
 * overwritten by this device. Before a copy is replaced, the old copy goes to
 * local backups, so a wrong sync never destroys work.
 */

const CONFIG_KEY = 'tempo.sync.config';
const META_KEY = 'tempo.sync.meta';
const DEVICE_KEY = 'tempo.device.v1';
const FILE_NAME = 'tempo-sync.json';

interface SyncDevice {
  id: string;
  name: string;
}

/** A short, friendly name for this device, shown when another device changed the cloud file. */
function describeDevice(): string {
  if (Capacitor.isNativePlatform()) return 'Android phone';
  try {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
    return os ? `${browser} on ${os}` : browser;
  } catch {
    return 'This device';
  }
}

/** This device's stable sync id and name, created once and kept on the phone. */
function readDevice(): SyncDevice {
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncDevice>;
      if (typeof parsed.id === 'string' && typeof parsed.name === 'string' && parsed.id && parsed.name) {
        return { id: parsed.id, name: parsed.name };
      }
    }
  } catch {
    // Create a new entry below.
  }
  const device: SyncDevice = {
    id: `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: describeDevice(),
  };
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(device));
  } catch {
    // The name is still used for this session.
  }
  return device;
}

export interface WebDavConfig {
  url: string;
  username: string;
  password: string;
  enabled: boolean;
}

interface SyncMeta {
  lastSyncedAt: number;
  remoteUpdatedAt: string;
  localHash: string;
  dirtyAt: number;
  lastError?: string;
  /** Name of the device that made the cloud copy. */
  remoteDevice?: string;
}

export interface SyncStatusInfo {
  lastSyncedAt: number;
  lastError?: string;
  remoteUpdatedAt: string;
  /** Name of the device that made the cloud copy. */
  remoteDevice?: string;
}

export interface SyncEnvelope {
  app: 'tempo';
  kind: 'sync';
  updatedAt: string;
  version: number;
  /** The device that saved this cloud copy. Older files do not have this. */
  device?: { id: string; name: string };
  data: AppData;
}

export type SyncResult =
  | { status: 'off'; message: string }
  | { status: 'same'; message: string }
  | { status: 'pushed'; message: string }
  | { status: 'pulled'; message: string; data: AppData }
  | { status: 'error'; message: string };

const EMPTY_META: SyncMeta = { lastSyncedAt: 0, remoteUpdatedAt: '', localHash: '', dirtyAt: 0 };

export function getSyncConfig(): WebDavConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WebDavConfig>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      url: typeof parsed.url === 'string' ? parsed.url : '',
      username: typeof parsed.username === 'string' ? parsed.username : '',
      password: typeof parsed.password === 'string' ? parsed.password : '',
      enabled: !!parsed.enabled,
    };
  } catch {
    return null;
  }
}

/** Clean the folder link: add https:// when missing and drop trailing slashes. */
export function normalizeSyncFolder(raw: string): string {
  let url = raw.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url.replace(/\/+$/, '');
}

/** Friendly problem text for a folder link, or null when the link looks usable. */
export function validateSyncUrl(raw: string): string | null {
  const url = normalizeSyncFolder(raw);
  if (!url) return 'Paste the link of your WebDAV folder first.';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return 'The folder link must start with https://';
    return null;
  } catch {
    return 'That folder link does not look like a web address.';
  }
}

export function syncFileUrl(config: Pick<WebDavConfig, 'url'>): string {
  return `${normalizeSyncFolder(config.url)}/${FILE_NAME}`;
}

export function saveSyncConfig(input: WebDavConfig): void {
  const next: WebDavConfig = {
    url: normalizeSyncFolder(input.url),
    username: input.username.trim(),
    password: input.password,
    enabled: !!input.enabled && !!input.url.trim(),
  };
  const before = getSyncConfig();
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
    // A new folder or account starts a fresh sync history.
    if (!before || before.url !== next.url || before.username !== next.username) writeMeta({ ...EMPTY_META });
  } catch {
    // ignore storage errors
  }
}

export function disableSync(): void {
  const current = getSyncConfig();
  if (!current) return;
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...current, enabled: false }));
  } catch {
    // ignore
  }
}

export function syncEnabled(): boolean {
  const config = getSyncConfig();
  return !!config && config.enabled && !!config.url.trim();
}

function readMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return { ...EMPTY_META };
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return {
      lastSyncedAt: Number(parsed.lastSyncedAt) || 0,
      remoteUpdatedAt: typeof parsed.remoteUpdatedAt === 'string' ? parsed.remoteUpdatedAt : '',
      localHash: typeof parsed.localHash === 'string' ? parsed.localHash : '',
      dirtyAt: Number(parsed.dirtyAt) || 0,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : undefined,
      remoteDevice: typeof parsed.remoteDevice === 'string' ? parsed.remoteDevice : undefined,
    };
  } catch {
    return { ...EMPTY_META };
  }
}

function writeMeta(meta: SyncMeta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

export function syncStatus(): SyncStatusInfo {
  const meta = readMeta();
  return {
    lastSyncedAt: meta.lastSyncedAt,
    lastError: meta.lastError,
    remoteUpdatedAt: meta.remoteUpdatedAt,
    remoteDevice: meta.remoteDevice,
  };
}

/** Short fingerprint of the workspace, used to tell whether it changed since the last sync. */
export function dataHash(data: AppData): string {
  const json = JSON.stringify(data);
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < json.length; i += 1) {
    const code = json.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 16777619) >>> 0;
    h2 = (Math.imul(h2, 31) + code) >>> 0;
  }
  return `${json.length}:${h1.toString(16)}:${h2.toString(16)}`;
}

/** Remember that local data changed since the last sync. */
export function noteLocalChange(data: AppData, now = Date.now()): void {
  if (!syncEnabled()) return;
  const meta = readMeta();
  const hash = dataHash(data);
  if (hash === meta.localHash) return;
  // A zero dirtyAt still means dirty. Keep the first dirty time, or set it now.
  writeMeta({ ...meta, dirtyAt: meta.dirtyAt > 0 ? meta.dirtyAt : now });
}

/** Record the exact workspace that arrived from a pull, so saving it is not a new local edit. */
export function markPulledData(data: AppData): void {
  const meta = readMeta();
  writeMeta({ ...meta, localHash: dataHash(data), dirtyAt: 0 });
}

function basicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return `Basic ${btoa(binary)}`;
}

function parseEnvelope(raw: unknown): SyncEnvelope {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      throw new Error('The sync file in your cloud folder is not valid JSON.');
    }
  }
  const env = obj as Partial<SyncEnvelope> | null;
  if (!env || typeof env !== 'object' || env.kind !== 'sync' || typeof env.updatedAt !== 'string') {
    throw new Error('The file tempo-sync.json in that folder was not made by Tempo.');
  }
  const checked = readBackup(env);
  if (checked.status === 'too-new') {
    throw new Error('The sync file comes from a newer version of Tempo. Update Tempo on this phone first.');
  }
  if (checked.status !== 'ok') throw new Error('The sync file in your cloud folder is damaged.');
  return {
    app: 'tempo',
    kind: 'sync',
    updatedAt: env.updatedAt,
    version: env.version ?? checked.data.version,
    device:
      env.device && typeof env.device === 'object' && typeof env.device.name === 'string' && env.device.name
        ? { id: typeof env.device.id === 'string' ? env.device.id : '', name: env.device.name }
        : undefined,
    data: checked.data,
  };
}

const NETWORK_HINT = 'Could not reach the cloud folder. Check the link and your internet connection. In a browser, the folder may block the request; the Android app works without that block.';

async function remoteGet(url: string, auth: string): Promise<SyncEnvelope | null> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({
      url,
      headers: { Authorization: auth, Accept: 'application/json' },
      connectTimeout: 15000,
      readTimeout: 20000,
    });
    if (res.status === 404) return null;
    if (res.status < 200 || res.status >= 300) throw new Error(`The cloud folder answered ${res.status}. Check the link, user name and password.`);
    return parseEnvelope(res.data);
  }
  let res: Response;
  try {
    res = await fetch(url, { method: 'GET', headers: { Authorization: auth, Accept: 'application/json' }, cache: 'no-store' });
  } catch {
    throw new Error(NETWORK_HINT);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The cloud folder answered ${res.status}. Check the link, user name and password.`);
  return parseEnvelope(await res.text());
}

async function remotePut(url: string, auth: string, envelope: SyncEnvelope): Promise<void> {
  const body = JSON.stringify(envelope);
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      url,
      method: 'PUT',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      data: body,
      connectTimeout: 15000,
      readTimeout: 25000,
    });
    if (res.status < 200 || res.status >= 300) throw new Error(`The cloud folder answered ${res.status} while saving.`);
    return;
  }
  let res: Response;
  try {
    res = await fetch(url, { method: 'PUT', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body });
  } catch {
    throw new Error(NETWORK_HINT);
  }
  if (!res.ok) throw new Error(`The cloud folder answered ${res.status} while saving.`);
}

let inFlight: Promise<SyncResult> | null = null;

/** Sync now. Only one sync runs at a time. */
export function syncWithWebDav(data: AppData, now = new Date()): Promise<SyncResult> {
  if (!inFlight) inFlight = runSync(data, now).finally(() => { inFlight = null; });
  return inFlight;
}

async function runSync(data: AppData, now: Date): Promise<SyncResult> {
  const config = getSyncConfig();
  if (!config || !config.enabled || !config.url.trim()) return { status: 'off', message: 'Cloud sync is off.' };
  const meta = readMeta();
  const fileUrl = syncFileUrl(config);
  try {
    const auth = basicAuth(config.username, config.password);
    const remote = await remoteGet(fileUrl, auth);
    const localHash = dataHash(data);
    const localChanged = localHash !== meta.localHash;
    const device = readDevice();

    const push = async (): Promise<SyncResult> => {
      const envelope: SyncEnvelope = { app: 'tempo', kind: 'sync', updatedAt: now.toISOString(), version: data.version, device, data };
      await remotePut(fileUrl, auth, envelope);
      writeMeta({ lastSyncedAt: now.getTime(), remoteUpdatedAt: envelope.updatedAt, localHash, dirtyAt: 0, lastError: undefined, remoteDevice: device.name });
      return {
        status: 'pushed',
        message: remote ? 'Synced: this device sent its latest changes to your cloud folder.' : 'Synced: your data is now saved in the cloud folder.',
      };
    };

    if (!remote) return await push();

    // Direction comes only from the remote copy. A changed cloud file was made
    // by another device, so this device must pull it and never push over it.
    const remoteChanged = remote.updatedAt !== meta.remoteUpdatedAt;
    const fromDevice = remote.device?.name && remote.device.id !== device.id ? remote.device.name : meta.remoteDevice;
    if (remoteChanged) {
      const remoteHash = dataHash(remote.data);
      const label = remote.device?.name && remote.device.id !== device.id ? remote.device.name : 'another device';
      if (remoteHash === localHash) {
        writeMeta({
          lastSyncedAt: now.getTime(),
          remoteUpdatedAt: remote.updatedAt,
          localHash,
          dirtyAt: 0,
          lastError: undefined,
          remoteDevice: fromDevice ?? label,
        });
        return { status: 'same', message: 'Already in sync with your cloud folder.' };
      }
      // This device has edits that were never sent. Keep them as a marked
      // conflict copy before the cloud copy replaces local data.
      const conflict = localChanged;
      try { saveLocalBackup(data, now, conflict ? 'conflict' : 'auto'); } catch { /* backup is best effort */ }
      writeMeta({
        lastSyncedAt: now.getTime(),
        remoteUpdatedAt: remote.updatedAt,
        localHash: remoteHash,
        dirtyAt: 0,
        lastError: undefined,
        remoteDevice: fromDevice ?? label,
      });
      return {
        status: 'pulled',
        message: conflict
          ? `Synced: changes from ${label} were loaded. Your unsent edits are kept as a conflict copy in Settings → Data & backup.`
          : `Synced: changes from ${label} were loaded.`,
        data: remote.data,
      };
    }

    // The cloud file did not change. Send local edits, even when dirtyAt is 0.
    if (localChanged) return await push();
    writeMeta({ ...meta, lastSyncedAt: now.getTime(), lastError: undefined, remoteDevice: meta.remoteDevice ?? fromDevice });
    return { status: 'same', message: 'Already in sync with your cloud folder.' };
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : 'Could not sync with the cloud folder.';
    writeMeta({ ...readMeta(), lastError: message });
    return { status: 'error', message };
  }
}
