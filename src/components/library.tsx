"use client";
import { useEffect, useState, type ReactNode } from "react";
import { getApi, type HomepageConfig } from "@/lib/api";

export function Head({ title, onAdd }: { title: string; onAdd: () => void }) {
  return <div className="head"><h1>{title}</h1><button type="button" className="add" onClick={onAdd} aria-label={`Add to ${title}`}>+</button></div>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className="dialog">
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
      setConfig(await getApi().updateHomepageConfig({ ...current, [key]: next, ...(next.includes(id) ? { [`show_${kind}s`]: true } : {}) }));
    } catch { onError("Could not update the homepage."); }
  }
  return { has, toggle };
}

export function Search({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <input type="search" className="input find" aria-label="Search" placeholder="Search" value={value} onChange={(e) => onChange(e.target.value)} />;
}

export const matches = (query: string, ...values: string[]) => values.join(" ").toLowerCase().includes(query.trim().toLowerCase());

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState("");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState("Copied"); }
    catch { setState("Copy failed"); }
    window.setTimeout(() => setState(""), 1500);
  }
  return <button type="button" onClick={() => void copy()} aria-live="polite">{state || label}</button>;
}

export function ErrorNote({ text }: { text: string }) {
  return <div role="alert" className="notice">{text}{text.startsWith("Could not load") && <button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button>}</div>;
}

const thumbs = new Map<string, Promise<string>>();
function thumbnail(url: string) {
  let found = thumbs.get(url);
  if (!found) {
    found = fetch(`/link-preview?url=${encodeURIComponent(url)}`)
      .then((res) => (res.ok ? res.json() : { image: "" }))
      .then((data: { image?: string }) => data.image ?? "")
      .catch(() => "");
    thumbs.set(url, found);
  }
  return found;
}

export function Card({ url, title, sub, image, children }: { url: string; title: string; sub: string; image?: string | null; children: ReactNode }) {
  const [src, setSrc] = useState(image ?? "");
  useEffect(() => {
    let live = true;
    setSrc(image ?? "");
    if (!image) void thumbnail(url).then((found) => { if (live) setSrc(found); });
    return () => { live = false; };
  }, [url, image]);
  return <li className="tile">
    <a className="tile-main" href={url} target="_blank" rel="noopener noreferrer">
      <span className="tile-shot">{src ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setSrc("")} /> : <b aria-hidden="true">{title.charAt(0).toUpperCase()}</b>}</span>
      <strong>{title}</strong>
      <span className="muted">{sub}</span>
    </a>
    <div className="item-actions">{children}</div>
  </li>;
}
