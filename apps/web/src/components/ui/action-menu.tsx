import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sortByLabel } from '../../i18n/options';
import { Button } from './button';

export type MenuAction = { id: string; label: string; run: (() => void) | undefined };

export function ActionMenu({ name, actions }: { name: string; actions: MenuAction[] }) {
  const { t, i18n } = useTranslation('finance');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const id = useId();
  const label = t('optionsFor', { name });

  useEffect(() => {
    if (!open) return;
    const menu = popup.current;
    if (!menu) return;
    // Keep the popup within the viewport for both left- and right-aligned rows.
    const { left, bottom, height } = menu.getBoundingClientRect();
    if (left < 8) menu.style.translate = `${8 - left}px 0`;
    if (bottom > window.innerHeight && (root.current?.getBoundingClientRect().top ?? 0) > height) {
      menu.dataset.above = 'true';
    }
    menu.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function close() {
    trigger.current?.focus();
    setOpen(false);
  }
  return (
    <div
      className="action-menu"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Button
        ref={trigger}
        variant="outline"
        aria-label={label}
        aria-haspopup="menu"
        disabled={actions.every((action) => !action.run)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {t('options')} <span aria-hidden="true">▾</span>
      </Button>
      {open && (
        <div
          ref={popup}
          id={id}
          role="menu"
          aria-label={label}
          className="action-menu-popup"
          onKeyDown={(event) => {
            if (event.key === 'Escape' || event.key === 'Tab') {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
              }
              close();
              return;
            }
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const items = Array.from(
              event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'),
            );
            const index = items.indexOf(document.activeElement as HTMLButtonElement);
            const last = items.length - 1;
            const next =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? last
                  : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
          }}
        >
          {sortByLabel(actions, i18n.language).map((action) => (
            <button
              key={action.id}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={!action.run}
              onClick={() => {
                close();
                action.run?.();
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
