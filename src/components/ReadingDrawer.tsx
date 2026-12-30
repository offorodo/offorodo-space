"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./reading-drawer.css";

const KEY = "reading:highlights-open";
// Below this width the panel covers the page instead of sitting beside it.
const OVERLAY = "(max-width:999px)";

/** The Highlights sidebar on the right of Reading. */
export function ReadingDrawer({ children, onOpen }: { children: (dismiss: () => void) => ReactNode; onOpen?: () => void }) {
  const [host, setHost] = useState<Element | null>(null);
  const [open, setOpen] = useState(false);

  // It must be a direct child of the shell, so the page can make room for it.
  useEffect(() => { setHost(document.querySelector(".shell")); }, []);
  // Open beside the page unless it was closed; phones start closed so the page shows.
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* storage blocked */ }
    setOpen(saved !== "0" && !matchMedia(OVERLAY).matches);
  }, []);
  useEffect(() => { if (open) onOpen?.(); }, [open, onOpen]);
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

  if (!host) return null;
  return createPortal(<>
    {!open && <button type="button" className="drawer-tab" aria-expanded="false" aria-controls="highlights-drawer" onClick={() => toggle(true)}>Highlights</button>}
    {open && <div className="drawer-shade" onClick={() => toggle(false)} />}
    <aside id="highlights-drawer" className="drawer" data-open={open} inert={!open} aria-label="Highlights">
      <header><h2>Highlights</h2><button type="button" className="drawer-close" aria-label="Close highlights" onClick={() => toggle(false)}>✕</button></header>
      <div className="drawer-body">{children(dismiss)}</div>
    </aside>
  </>, host);
}
