import type { CSSProperties } from 'react';
import type { Collaborator } from '../types';

interface AvatarProps {
  person?: Collaborator;
  size?: number;
  ring?: boolean;
  title?: string;
  muted?: boolean;
}

export function Avatar({ person, size = 28, ring = false, title, muted = false }: AvatarProps) {
  const style: CSSProperties = {
    width: size,
    height: size,
    fontSize: Math.max(9, Math.round(size * 0.36)),
    background: muted ? 'var(--surface-3)' : person?.color ?? 'var(--accent)',
    color: muted ? 'var(--text-3)' : '#fff',
    boxShadow: ring ? '0 0 0 2px var(--surface)' : undefined,
  };
  return (
    <span className="avatar" style={style} title={title ?? person?.name} aria-label={title ?? person?.name}>
      {person?.avatar ? <img src={person.avatar} alt={person.name} /> : person?.initials ?? '?'}
    </span>
  );
}

export function AvatarStack({ ids, people, max = 3, size = 24 }: { ids: string[]; people: Collaborator[]; max?: number; size?: number }) {
  const shown = ids.map((id) => people.find((p) => p.id === id)).filter(Boolean) as Collaborator[];
  if (shown.length === 0) return null;
  const extra = shown.length - max;
  return (
    <span className="avatar-stack">
      {shown.slice(0, max).map((p) => (
        <Avatar key={p.id} person={p} size={size} ring />
      ))}
      {extra > 0 && (
        <span className="avatar avatar-extra" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
          +{extra}
        </span>
      )}
    </span>
  );
}
