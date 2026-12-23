"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { getApi, type HomepageConfig } from "@/lib/api";
import { Shot } from "./Shot";
import { IconButton, type IconName } from "./icons";

export function Head({ title, onAdd }: { title: string; onAdd: () => void }) {
  return <div className="head"><h1>{title}</h1><button type="button" className="add" onClick={onAdd} aria-label={`Add to ${title}`}>+</button></div>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  // Captured during the first render, before autoFocus moves focus into the dialog.
  const [opener] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
    // Keep Tab inside the dialog, and give focus back to whatever opened it.
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !dialog) return;
      const items = [...dialog.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled), select, textarea, summary")].filter((x) => x.offsetParent);
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge) { e.preventDefault(); items[e.shiftKey ? items.length - 1 : 0]?.focus(); }
    };
    dialog?.addEventListener("keydown", trap);
    return () => { dialog?.removeEventListener("keydown", trap); if (!dialog?.isConnected) opener?.focus(); };
  }, [opener]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="dialog">
      <div className="dialog-head"><h2>{title}</h2><button type="button" className="btn" onClick={onClose} aria-label="Close">×</button></div>
      {children}
    </section>
  </div>;
}

export function Row({ title, sub, onOpen, children }: { title: string; sub: string; onOpen: () => void; children: ReactNode }) {
  return <li className="item">
    <button type="button" className="item-main" onClick={onOpen}><strong>{title}</strong><span className="muted">{sub}</span></button>
    <div className="item-actions">{children}</div>
  </li>;
}

type Kind = "project" | "bookmark" | "collection";

export function useHomepage(kind: Kind, onError: (message: string) => void) {
  const [config, setConfig] = useState<HomepageConfig | null>(null);
  useEffect(() => { getApi().getHomepageConfig().then(setConfig).catch(() => {}); }, []);
  const key = `selected_${kind}_ids` as const;
  const has = (id: string) => config?.[key]?.includes(id) ?? false;
  async function toggle(id: string) {
    try {
      const current = await getApi().getHomepageConfig();
      const ids = current[key] ?? [];
      const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
      const { draft, ...live } = current;
      const change = { [key]: next, ...(next.includes(id) ? { [`show_${kind}s`]: true } : {}) };
      setConfig(await getApi().updateHomepageConfig({ ...live, ...change }));
      // keep a pending draft in step, so publishing it later does not undo this
      if (draft) await getApi().updateHomepageConfig({ ...draft, ...change, draft: true });
    } catch { onError("Could not update the homepage."); }
  }
  return { has, toggle };
}

export function Search({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <input type="search" className="input find" aria-label="Search" placeholder="Search" value={value} onChange={(e) => onChange(e.target.value)} />;
}

export const matches = (query: string, ...values: string[]) => values.join(" ").toLowerCase().includes(query.trim().toLowerCase());

export function CopyButton({ text, label, icon }: { text: string; label: string; icon?: IconName }) {
  const [state, setState] = useState("");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState("Copied"); }
    catch { setState("Copy failed"); }
    window.setTimeout(() => setState(""), 1500);
  }
  if (icon) return <IconButton icon={state === "Copied" ? "check" : icon} label={state || label} onClick={() => void copy()} />;
  return <button type="button" onClick={() => void copy()} aria-live="polite">{state || label}</button>;
}

export function ErrorNote({ text }: { text: string }) {
  return <div role="alert" className="notice">{text}{text.startsWith("Could not load") && <button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button>}</div>;
}

type Thumb = { image?: string };
const thumbs = new Map<string, Promise<Thumb>>();
function thumbnail(url: string) {
  let found = thumbs.get(url);
  if (!found) {
    found = fetch(`/link-preview?url=${encodeURIComponent(url)}`)
      .then((res) => (res.ok ? (res.json() as Promise<Thumb>) : Promise.reject(new Error())))
      .catch(() => { thumbs.delete(url); return {}; });
    thumbs.set(url, found);
  }
  return found;
}

/** Preview card. Clicking it opens the link, or calls `onOpen` when given. Without a `url` it shows the initial. */
export function Card({ url, title, sub, image, onOpen, children }: { url?: string | null; title: string; sub: ReactNode; image?: string | null; onOpen?: () => void; children: ReactNode }) {
  const [found, setFound] = useState<Thumb>({});
  useEffect(() => {
    let live = true;
    setFound({});
    if (url && !image) void thumbnail(url).then((next) => { if (live) setFound(next); });
    return () => { live = false; };
  }, [url, image]);
  const letter = <b aria-hidden="true">{title.charAt(0).toUpperCase()}</b>;
  const body = <>
    <span className="tile-shot">{url ? <Shot url={url} image={image || found.image} fallback={letter} /> : letter}</span>
    <strong>{title}</strong>
    <span className="muted">{sub}</span>
  </>;
  return <li className="tile">
    {onOpen ? <button type="button" className="tile-main" onClick={onOpen}>{body}</button>
      : <a className="tile-main" href={url ?? undefined} target="_blank" rel="noopener noreferrer">{body}</a>}
    <div className="item-actions">{children}</div>
  </li>;
}

type Sortable = { title: string; updated_at: string };

/** Search, sort and grid/list controls. Press "/" to jump to search. */
export function useView<T extends Sortable>(name: string, items: T[], text: (item: T) => string) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("default");
  const [view, setView] = useState("tiles");
  useEffect(() => {
    try { setView(localStorage.getItem(`view:${name}`) ?? "tiles"); } catch { /* storage blocked */ }
    setQuery(new URLSearchParams(window.location.search).get("q") ?? "");
    const find = (e: Event) => setQuery((e as CustomEvent<string>).detail);
    window.addEventListener("palette-find", find);
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, select, [role=dialog]");
      if (e.key === "/" && !typing) { e.preventDefault(); document.querySelector<HTMLInputElement>("input.find")?.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("palette-find", find); };
  }, [name]);
  function choose(next: string) {
    setView(next);
    try { localStorage.setItem(`view:${name}`, next); } catch { /* storage blocked */ }
  }
  const shown = items.filter((item) => matches(query, text(item)));
  if (sort === "name") shown.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "recent") shown.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const toolbar = items.length > 0 && <div className="toolbar">
    <Search value={query} onChange={setQuery} />
    <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}><option value="default">Default order</option><option value="recent">Recently updated</option><option value="name">Name</option></select>
    <div className="segments" role="group" aria-label="Layout">
      {[["tiles", "Grid"], ["rows", "List"]].map(([value, label]) => <button type="button" key={value} aria-pressed={view === value} onClick={() => choose(value)}>{label}</button>)}
    </div>
  </div>;
  return { shown, view, sort, toolbar, none: items.length > 0 && !shown.length };
}
