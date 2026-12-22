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
