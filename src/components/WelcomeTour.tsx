import { useState } from 'react';
import { Modal } from './Modal';

const STEPS = [
  {
    art: 'Tempo',
    title: 'Make time feel lighter',
    text: 'Tempo keeps tasks, calendar, focus, habits, money and diary in one calm place. This short tour shows where things live.',
  },
  {
    art: 'Today',
    title: 'Start from Today',
    text: 'Today shows your open tasks and today’s rhythm. Add a task with the Add button or press N. Long press a task for quick actions like complete, move or copy to another day.',
  },
  {
    art: 'Calendar',
    title: 'Calendar and focus timer',
    text: 'Use Day, 3 days or Week in Calendar. Long press an empty time slot to add a task there. Drag a block to move it, or pull the top and bottom edges to change its times. Start a focus session from Focus timer.',
  },
  {
    art: 'More',
    title: 'Habits, money, diary and stats',
    text: 'Set daily habits and weekly or monthly goals. Track spending and budgets with your wishlist. Write diary pages with photos and tags. Statistics shows trends, goal reports and task history.',
  },
  {
    art: 'Safe',
    title: 'Your data stays yours',
    text: 'Settings holds themes, active hours, PIN lock, backup and restore. You can find any section with the search box in Settings. You can open this tour again from Settings → Data & backup.',
  },
];

export function WelcomeTour({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <Modal
      title="Welcome to Tempo"
      onClose={onDone}
      size="sm"
      className="welcome-tour-modal"
      footer={
        <div className="tour-foot">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>Skip tour</button>
          <div className="tour-dots" aria-hidden="true">
            {STEPS.map((_, i) => <i key={i} className={i === step ? 'is-active' : ''} />)}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => (last ? onDone() : setStep((s) => s + 1))}
          >
            {last ? 'Start using Tempo' : 'Next'}
          </button>
        </div>
      }
    >
      <div className="tour-body">
        <div className="tour-art">{current.art}</div>
        <h3>{current.title}</h3>
        <p>{current.text}</p>
      </div>
    </Modal>
  );
}
