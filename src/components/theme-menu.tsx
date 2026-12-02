'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';
import { Check, ChevronDown, Monitor, Moon, Sun, SunMoon } from 'lucide-react';

const options = [
  { value: 'system', label: 'Match device', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];
const subscribe = () => () => {};

export function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const selected = menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    (selected ?? menu.current?.querySelector<HTMLButtonElement>('button'))?.focus();
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className="theme-control" ref={container}>
      <button
        ref={trigger}
        id={id}
        className="theme-trigger"
        type="button"
        aria-label="Color theme"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <SunMoon className="theme-icon" aria-hidden size={18} />
        <span>Theme</span>
        <ChevronDown aria-hidden size={15} />
      </button>
      {open && (
        <div
          ref={menu}
          id={`${id}-menu`}
          className="theme-menu"
          role="menu"
          aria-labelledby={id}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              close();
            }
            if (event.key === 'Tab') setOpen(false);
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const items = Array.from(
              menu.current?.querySelectorAll<HTMLButtonElement>('button') ?? [],
            );
            const current = items.indexOf(document.activeElement as HTMLButtonElement);
            const next =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? items.length - 1
                  : (current + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
            items[next]?.focus();
          }}
        >
          {options.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={mounted && (theme ?? 'system') === value}
              tabIndex={-1}
              onClick={() => {
                setTheme(value);
                close();
              }}
            >
              <Icon aria-hidden size={17} />
              <span>{label}</span>
              {mounted && (theme ?? 'system') === value && (
                <Check className="theme-check" aria-hidden size={16} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
