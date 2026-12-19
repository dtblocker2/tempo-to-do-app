import type { ReactNode } from 'react';
import { Check, Sparkles } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  text?: string;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ title, text, action, compact = false }: EmptyStateProps) {
  return (
    <div className={`empty-state ${compact ? 'is-compact' : ''}`}>
      <div className="empty-art" aria-hidden="true">
        <span className="empty-blob empty-blob-a" />
        <span className="empty-blob empty-blob-b" />
        <span className="empty-sun" />
        <div className="empty-note empty-note-a"><Check size={14} strokeWidth={3} /></div>
        <div className="empty-note empty-note-b"><Sparkles size={13} /></div>
        <div className="empty-paper">
          <span />
          <span />
          <span />
        </div>
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}
