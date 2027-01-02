"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { getApi, type HomepageConfig } from "@/lib/api";
import { Shot } from "./Shot";
import { IconButton, LayoutToggle, type IconName } from "./icons";
import { toast } from "./toast";
import { useAccess } from "./Access";
import { DEFAULT_SECTIONS } from "@/lib/sections";
import { editHomepage, listedChange } from "@/lib/publish";
import { addNote, removeNote, syncNote, noteSectionId, MAX_SECTIONS } from "@/lib/homeNotes";
import type { Section } from "@/lib/api/types";

export function Head({ title, onAdd, children }: { title: string; onAdd: () => void; children?: ReactNode }) {
  return <div className="head"><h1>{title}</h1>{children}<button type="button" className="add" onClick={onAdd} aria-label={`Add to ${title}`} title="Add (Space)" aria-keyshortcuts="Space">+</button></div>;
}

export function Modal({ title, onClose, children, heading, className, scrimClass }: { title: string; onClose: () => void; children: ReactNode; heading?: ReactNode; className?: string; scrimClass?: string }) {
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
  // Rendered at the top of the shell, so an animated or hidden parent cannot move or hide it.
  return createPortal(<div className={scrimClass ? `scrim ${scrimClass}` : "scrim"} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={className ? `dialog ${className}` : "dialog"}>
      <div className="dialog-head"><h2>{heading ?? title}</h2><button type="button" className="btn" onClick={onClose} aria-label="Close">×</button></div>
      {children}
    </section>
  </div>, document.querySelector(".shell") ?? document.body);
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
  const { guest } = useAccess();
  useEffect(() => { if (!guest) getApi().getHomepageConfig().then(setConfig).catch(() => {}); }, [guest]);
  const key = `selected_${kind}_ids` as const;
  const has = (id: string) => config?.[key]?.includes(id) ?? false;
  /** `publicIds` are all the public items of this kind, needed if the homepage has no list yet. */
  async function toggle(id: string, publicIds: string[] = []) {
    try {
      const api = getApi();
      let on = false;
      setConfig(await editHomepage(api, (c) => {
        on = !(c[key] ?? []).includes(id);
        return listedChange(c, kind, id, on, publicIds);
      }));
      toast(on ? "Added to your homepage" : "Removed from your homepage");
    } catch { onError("Could not update the homepage."); }
  }
  return { has, toggle };
}

/** Publishes vault notes to the homepage and keeps them in step with edits and deletes. */
export function useHomepageNotes(onError: (message: string) => void) {
  const [config, setConfig] = useState<HomepageConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const { guest } = useAccess();
  useEffect(() => { if (!guest) getApi().getHomepageConfig().then(setConfig).catch(() => {}); }, [guest]);
  const has = (noteId: string) => config?.sections?.some((s) => s.id === noteSectionId(noteId) && !s.hidden) ?? false;

  // One change at a time, so a quick second click cannot overwrite the first.
  function change(edit: (sections?: Section[]) => Section[], done: string, reveal = false) {
    const run = queue.current.then(async () => {
      setBusy(true);
      try {
        const current = await getApi().getHomepageConfig();
        const { draft, ...live } = current;
        const before = live.sections ?? DEFAULT_SECTIONS;
        const sections = edit(before);
        if (JSON.stringify(sections) === JSON.stringify(before)) return;
        if (sections.length > MAX_SECTIONS) { onError(`Your homepage holds ${MAX_SECTIONS} posts and notes. Remove one first.`); return; }
        const shown = (hidden?: string[]) => (reveal ? { hidden_blocks: (hidden ?? []).filter((x) => x !== "notes") } : {});
        setConfig(await getApi().updateHomepageConfig({ ...live, sections, ...shown(live.hidden_blocks) }));
        // keep a pending draft in step, so publishing it later does not undo this
        if (draft) await getApi().updateHomepageConfig({ ...draft, sections: edit(draft.sections ?? before).slice(0, MAX_SECTIONS), ...shown(draft.hidden_blocks), draft: true });
        toast(done);
      } catch { onError("Could not update the homepage."); }
      finally { setBusy(false); }
    });
    queue.current = run;
    return run;
  }
  return {
    has, busy,
    publish: (note: { id: string; name: string; content: string }) => change((s) => addNote(s, note), "Published to your homepage", true),
    unpublish: (noteId: string) => change((s) => removeNote(s, noteId), "Removed from your homepage"),
    sync: (note: { id: string; name: string; content: string }, oldName?: string) => change((s) => syncNote(s, note, oldName), "Homepage copy updated"),
  };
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
  // Offline, the banner already explains a failed load, and saved items show below it.
  if (typeof navigator !== "undefined" && !navigator.onLine && text.startsWith("Could not load")) return null;
  return <div role="alert" className="notice">{text}{text.startsWith("Could not load") && <button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button>}</div>;
}

type Thumb = { image?: string };
const thumbs = new Map<string, Promise<Thumb>>();
export function thumbnail(url: string) {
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
export function Card({ url, title, sub, image, onOpen, selected, meta, pressed, leaving, children }: { leaving?: boolean; meta?: ReactNode; pressed?: boolean; selected?: boolean; url?: string | null; title: string; sub: ReactNode; image?: string | null; onOpen?: () => void; children: ReactNode }) {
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
    {meta && <span className="tile-meta">{meta}</span>}
  </>;
  return <li className={`tile${selected ? " selected" : ""}${leaving ? " leaving" : ""}`}>
    {onOpen ? <button type="button" className="tile-main" onClick={onOpen} aria-pressed={pressed}>{body}</button>
      : <a className="tile-main" href={url ?? undefined} target="_blank" rel="noopener noreferrer">{body}</a>}
    <div className="item-actions">{children}</div>
  </li>;
}

type Sortable = { title: string; updated_at: string };

/** Search, sort and grid/list controls. Press "/" to jump to search. */
export function useView<T extends Sortable>(name: string, items: T[], text: (item: T) => string, lead?: React.ReactNode) {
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
  const toolbar = (items.length > 0 || !!lead) && <div className="toolbar">
    {lead}
    {items.length > 0 && <><Search value={query} onChange={setQuery} />
    <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}><option value="default">Default</option><option value="recent">Recent</option><option value="name">Name</option></select>
    <LayoutToggle view={view} onChange={choose} /></>}
  </div>;
  return { shown, view, sort, query, toolbar, none: items.length > 0 && !shown.length };
}
