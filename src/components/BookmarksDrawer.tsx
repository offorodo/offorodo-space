"use client";

import { useEffect, useState } from "react";
import { getApi } from "@/lib/api";
import type { Bookmark } from "@/lib/api/types";
import { domain } from "@/lib/reading";
import { Icon } from "./icons";
import "./bookmarks-drawer.css";

const KEY = "reading:bookmarks-open";
// Below this width the panel covers the page instead of sitting beside it.
const OVERLAY = "(max-width:999px)";

/** A view of Bookmarks beside Reading. It only reads; nothing here touches the Reading library. */
export function BookmarksDrawer() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Bookmark[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [tries, setTries] = useState(0);

  // A remembered open panel would hide the page on a phone, so phones start closed.
  useEffect(() => { try { setOpen(localStorage.getItem(KEY) === "1" && !matchMedia(OVERLAY).matches); } catch { /* storage blocked */ } }, []);
  const toggle = (next: boolean) => {
    setOpen(next);
    try { if (!matchMedia(OVERLAY).matches) localStorage.setItem(KEY, next ? "1" : "0"); } catch { /* storage blocked */ }
  };

  // Loaded on each opening, so saves made since are listed.
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    setFailed(false);
    getApi().getBookmarks(c.signal).then(setItems).catch(() => { if (!c.signal.aborted) setFailed(true); });
    return () => c.abort();
  }, [open, tries]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && matchMedia(OVERLAY).matches) toggle(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  const q = query.trim().toLowerCase();
  const list = (items ?? []).filter((b) => `${b.title} ${b.url}`.toLowerCase().includes(q));

  return <>
    {!open && <button type="button" className="drawer-tab" aria-expanded="false" aria-controls="bookmarks-drawer" onClick={() => toggle(true)}>Bookmarks</button>}
    {open && <div className="drawer-shade" onClick={() => toggle(false)} />}
    <aside id="bookmarks-drawer" className="drawer" data-open={open} inert={!open} aria-label="Bookmarks">
      <header><h2>Bookmarks</h2><button type="button" className="drawer-close" aria-label="Close bookmarks" onClick={() => toggle(false)}>✕</button></header>
      <input className="input" type="search" placeholder="Search bookmarks" aria-label="Search bookmarks" value={query} onChange={(e) => setQuery(e.target.value)} />
      {failed ? <p role="alert">Bookmarks could not be loaded. <button type="button" className="btn" onClick={() => setTries(tries + 1)}>Try again</button></p>
        : !items ? <p role="status">Loading…</p>
        : !list.length ? <p>{items.length ? "No bookmark matches." : "No bookmarks yet."}</p>
        : <ul>{list.map((b) => {
          const href = /^https?:\/\//i.test(b.url) ? b.url : undefined;
          return <li key={b.id}>
            <a className="drawer-link" href={href}><span>{b.title}</span><small>{domain(b.url)}</small></a>
            <a className="drawer-new" href={href} target="_blank" rel="noopener noreferrer" title="Open in a new tab" aria-label={`Open ${b.title} in a new tab`}><Icon name="external" /></a>
          </li>;
        })}</ul>}
    </aside>
  </>;
}
