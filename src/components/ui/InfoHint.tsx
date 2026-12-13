import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

type InfoHintProps = {
  label: string;
  children: ReactNode;
  className?: string;
};

export default function InfoHint({ label, children, className = '' }: InfoHintProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open || !button.current || !panel.current) return;
    const anchor = button.current.getBoundingClientRect();
    const box = panel.current.getBoundingClientRect();
    const below = anchor.bottom + 8;
    panel.current.style.left = `${Math.max(12, Math.min(window.innerWidth - box.width - 12, anchor.right - box.width))}px`;
    panel.current.style.top = `${Math.max(12, Math.min(window.innerHeight - box.height - 12,
      below + box.height <= window.innerHeight - 12 ? below : anchor.top - box.height - 8))}px`;
  }, [open, children]);

  useEffect(() => {
    if (!open) return;
    // Only explicit activation opens help; keep at most one disclosure visible.
    document.dispatchEvent(new CustomEvent('game:help-open', { detail: id }));
    const dismiss = () => setOpen(false);
    const otherHint = (event: Event) => { if ((event as CustomEvent<string>).detail !== id) dismiss(); };
    const outside = (event: Event) => {
      if (event.target instanceof Node && !button.current?.contains(event.target) && !panel.current?.contains(event.target)) dismiss();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss(); }
    };
    document.addEventListener('game:help-open', otherHint);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', outside, true);
    return () => {
      document.removeEventListener('game:help-open', otherHint);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', outside, true);
    };
  }, [open, id]);

  const content = <><strong className="info-hint-title">{label}</strong>{children}</>;
  return <>
    <button ref={button} type="button" className={`info-hint-trigger ${className}`} aria-label={label}
      aria-expanded={open} aria-controls={id} aria-describedby={open ? id : undefined}
      onClick={event => { event.stopPropagation(); setOpen(previous => !previous); }}>
      <span aria-hidden="true">i</span>
    </button>
    {open ? createPortal(<div ref={panel} id={id} className="info-hint-panel" role="region" aria-label={label}
      onClick={event => event.stopPropagation()}>{content}</div>, document.body)
      : <div id={id} hidden data-help-content>{content}</div>}
  </>;
}
