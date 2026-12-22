import { useCallback, useEffect, useState } from 'react';
import { formatBackupSize } from '../lib/backup';
import { measureStorage, pruneUnusedMedia, type StorageInfo } from '../lib/mediaStore';
import { useStore } from '../lib/store';

function sizeLabel(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  return formatBackupSize(bytes);
}

/**
 * Storage meter for Settings -> Data & backup. Shows how much of the small
 * 5 MB localStorage area the workspace uses, and how much space the diary
 * pictures, drawings, attachments and fonts take on the device.
 */
export function StorageMeter() {
  const { data, notify } = useStore();
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setInfo(await measureStorage());
  }, []);

  useEffect(() => {
    let alive = true;
    void measureStorage().then((next) => {
      if (alive) setInfo(next);
    });
    return () => {
      alive = false;
    };
  }, [data]);

  const cleanUnused = async () => {
    if (busy) return;
    setBusy(true);
    const result = await pruneUnusedMedia(data);
    await refresh();
    setBusy(false);
    if (result.removed > 0) {
      notify(`Removed ${result.removed} unused ${result.removed === 1 ? 'file' : 'files'} (${formatBackupSize(result.freed)} freed)`, 'success');
    } else {
      notify('No unused files to remove');
    }
  };

  if (!info) return null;

  const localPct = Math.min(100, Math.round((info.local.bytes / info.local.limit) * 100));
  const nearFull = localPct >= 75;
  const kinds = info.media.byKind;
  const pictures = kinds.image.count + kinds.drawing.count;
  const picturesBytes = kinds.image.bytes + kinds.drawing.bytes;

  return (
    <div className="backup-block storage-meter">
      <div className="settings-subhead backup-head">
        <h3>Storage</h3>
        {info.media.count > 0 && (
          <button type="button" className="btn btn-soft btn-sm" onClick={() => void cleanUnused()} disabled={busy}>
            {busy ? 'Cleaning…' : 'Clean unused files'}
          </button>
        )}
      </div>
      <p className="settings-note">
        Diary pictures, drawings, attachments and imported fonts are kept in a larger storage area on this device. The
        main save and the automatic backups hold only short links to them, so Tempo does not fill the 5 MB local
        storage area and drop Trash or backups.
      </p>
      <div className="storage-row">
        <div className="storage-row-head">
          <span>App data (local storage)</span>
          <strong>
            {formatBackupSize(info.local.bytes)} of 5 MB
          </strong>
        </div>
        <div
          className="storage-bar"
          role="progressbar"
          aria-label="Local storage use"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={localPct}
        >
          <span className={nearFull ? 'is-high' : ''} style={{ width: `${localPct}%` }} />
        </div>
        {nearFull && (
          <p className="storage-warn">
            Local storage is {localPct}% full. Export a backup, then remove large diary items you no longer need.
          </p>
        )}
      </div>
      <div className="storage-row">
        <div className="storage-row-head">
          <span>Diary files and fonts (device storage)</span>
          <strong>
            {sizeLabel(info.media.bytes)} · {info.media.count} {info.media.count === 1 ? 'file' : 'files'}
          </strong>
        </div>
        <ul className="storage-breakdown">
          <li>
            Pictures and drawings
            <span>
              {pictures} · {sizeLabel(picturesBytes)}
            </span>
          </li>
          <li>
            Attachments
            <span>
              {kinds.attachment.count} · {sizeLabel(kinds.attachment.bytes)}
            </span>
          </li>
          <li>
            Imported fonts
            <span>
              {kinds.font.count} · {sizeLabel(kinds.font.bytes)}
            </span>
          </li>
        </ul>
      </div>
      {typeof info.quota === 'number' && info.quota > 0 && typeof info.usage === 'number' && (
        <p className="settings-note">
          Device storage used by Tempo: {sizeLabel(info.usage)} of about {sizeLabel(info.quota)} available to this app.
        </p>
      )}
    </div>
  );
}
