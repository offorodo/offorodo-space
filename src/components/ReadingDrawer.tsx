"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { IconButton } from "./icons";
import "./reading-drawer.css";
import { useDrawerSwipe } from "./useDrawerSwipe";

const KEY = "reading:highlights-open";
// Below this width the panel covers the page instead of sitting beside it.
const OVERLAY = "(max-width:999px)";

/** One article's highlights, beside the page. Its button is placed into `slot`, in the reader's top bar. */
export function ReadingDrawer({ children, slot }: { children: (dismiss: () => void) => ReactNode; slot: Element | null }) {
  const [host, setHost] = useState<Element | null>(null);
  const [open, setOpen] = useState(false);

  // It must be a direct child of the shell, so the page can make room for it.
  useEffect(() => { setHost(document.querySelector(".shell")); }, []);
  // Closed until asked for; a wide screen remembers that it was left open.
  useEffect(() => {
    try { setOpen(localStorage.getItem(KEY) === "1" && !matchMedia(OVERLAY).matches); } catch { /* storage blocked */ }
  }, []);
  const toggle = (next: boolean) => {
    setOpen(next);
    try { if (!matchMedia(OVERLAY).matches) localStorage.setItem(KEY, next ? "1" : "0"); } catch { /* storage blocked */ }
  };
  // After picking a highlight on a phone, get the panel out of the way.
  const dismiss = () => { if (matchMedia(OVERLAY).matches) setOpen(false); };

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && matchMedia(OVERLAY).matches) setOpen(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  // Touch: swipe in from the left edge to open, swipe left to close.
  useDrawerSwipe(open, (next) => flushSync(() => toggle(next)));

  // Compact mode's button, which replaces "Add" on an article.
  useEffect(() => {
    const flip = () => toggle(!open);
    window.addEventListener("toggle-highlights", flip);
    return () => window.removeEventListener("toggle-highlights", flip);
  });

  if (!host) return null;
  return <>
    {slot && createPortal(<IconButton className="reading-highlights-trigger" icon="highlight" label="Highlights" aria-pressed={open} aria-expanded={open} aria-controls="highlights-drawer" onClick={() => toggle(!open)} />, slot)}
    {createPortal(<>
      {/* Phones: the same button again, down where the thumb is. */}
      <IconButton className="reading-fab" icon="highlight" label="Open highlights" aria-expanded={open} aria-controls="highlights-drawer" onClick={() => toggle(true)} />
      <div className="drawer-shade" data-open={open} aria-hidden="true" onClick={() => toggle(false)} />
      <aside id="highlights-drawer" className="drawer" data-open={open} inert={!open} aria-label="Highlights">
        <header><h2>Highlights</h2><button type="button" className="drawer-close" aria-label="Close highlights" onClick={() => toggle(false)}>✕</button></header>
        <div className="drawer-body">{children(dismiss)}</div>
      </aside>
    </>, host)}
  </>;
}
