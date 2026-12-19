import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface ViewMenuOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  hint?: string;
}

export interface ViewMenuGroup<T extends string> {
  label: string;
  options: ViewMenuOption<T>[];
}

interface ViewMenuProps<T extends string> {
  label: string;
  value: T;
  groups: ViewMenuGroup<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
}

/** Grouped dropdown for choosing a view. Sits next to the section title. */
export function ViewMenu<T extends string>({ label, value, groups, onChange, ariaLabel }: ViewMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = groups.flatMap((g) => g.options).find((o) => o.value === value);

  return (
    <div className="view-menu" ref={ref}>
      <button
        type="button"
        className={`view-menu-trigger ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel ?? label}
      >
        {current?.icon}
        <span>{current?.label ?? label}</span>
        <ChevronDown size={16} className="view-menu-chevron" />
      </button>
      {open && (
        <div className="view-menu-pop" role="menu" aria-label={ariaLabel ?? label}>
          {groups.map((group) => (
            <div key={group.label} className="view-menu-group" role="group" aria-label={group.label}>
              <span className="view-menu-group-label">{group.label}</span>
              {group.options.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={opt.value === value}
                  className={`view-menu-item ${opt.value === value ? 'is-active' : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  {opt.icon}
                  <span className="view-menu-item-text">
                    <strong>{opt.label}</strong>
                    {opt.hint && <em>{opt.hint}</em>}
                  </span>
                  {opt.value === value && <Check size={16} className="view-menu-check" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
