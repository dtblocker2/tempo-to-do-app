import { AlertTriangle, Square } from 'lucide-react';
import { Modal } from './Modal';

interface ShortSessionModalProps {
  /** Extra line that explains what will happen after the stop. */
  detail?: string;
  onKeep: () => void;
  onStop: () => void;
}

/** Warning shown before a work session under 5 minutes is thrown away. */
export function ShortSessionModal({ detail, onKeep, onStop }: ShortSessionModalProps) {
  return (
    <Modal title="This session is too short to be recorded" onClose={onKeep} size="sm">
      <div className="short-session-body">
        <div className="short-session-warn">
          <AlertTriangle size={22} />
          <div>
            <strong>Are you sure you want to stop?</strong>
            <p>
              Work time under 5 minutes is not saved to your focus history. Only breaks are never recorded.
              {detail ? ` ${detail}` : ''}
            </p>
          </div>
        </div>
        <div className="modal-actions-row">
          <div className="modal-actions-left" />
          <div className="modal-actions-right">
            <button type="button" className="btn btn-ghost" onClick={onKeep}>Keep going</button>
            <button type="button" className="btn btn-danger" onClick={onStop}><Square size={14} fill="currentColor" /> Stop and discard</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
