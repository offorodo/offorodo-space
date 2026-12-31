"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./icons";
import "./reading-drawer.css";

type Content = (dismiss: () => void) => ReactNode;

/** A compact, floating frosted-glass highlights menu. It never changes article layout. */
export function ReadingDrawer({ children, slot }: { children: Content; slot: Element | null }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const dismiss = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || panel.current?.contains(target) || slot?.contains(target)) return;
      dismiss();
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open, slot]);

  return <>
    {slot && createPortal(
      <IconButton icon="highlight" label="Highlights" aria-pressed={open} aria-expanded={open}
        aria-controls="reader-highlights-popover" onClick={() => setOpen((value) => !value)} />,
      slot
    )}
    {open && createPortal(
      <aside ref={panel} id="reader-highlights-popover" className="reader-highlights-popover"
        role="dialog" aria-label="Highlights">
        <header>
          <h2>Highlights</h2>
          <button type="button" className="reader-popover-close" aria-label="Close highlights" onClick={dismiss}>×</button>
        </header>
        <div className="reader-highlights-body">{children(dismiss)}</div>
      </aside>,
      document.body
    )}
  </>;
}
