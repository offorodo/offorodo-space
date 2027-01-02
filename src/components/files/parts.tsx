"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "../icons";
import { listing } from "./data";

/** Folder tree that loads each level when it is opened. `version` reloads it after a change. */
export function Tree({ path, label, at, version, onPick, onDropOn, open: start = false }: {
  path: string; label: string; at: string; version: number; onPick: (p: string) => void; onDropOn?: (p: string, e: React.DragEvent) => void; open?: boolean;
}) {
  const [open, setOpen] = useState(start);
  const [kids, setKids] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (at.startsWith(`${path}/`)) setOpen(true); }, [at, path]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    listing(path).then((l) => { if (live) { setFailed(false); setKids(l.entries.filter((e) => e.dir).map((e) => e.name).sort((a, b) => a.localeCompare(b))); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [open, path, version]);
  return <li>
    <div className="fm-node" aria-current={at === path || undefined} onDragOver={(e) => onDropOn && e.preventDefault()} onDrop={(e) => onDropOn?.(path, e)}>
      <button type="button" className="fm-twist" aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${label}`} onClick={() => setOpen(!open)}>›</button>
      <button type="button" className="fm-name" onClick={() => onPick(path)}><Icon name="folder" /><span>{label}</span></button>
    </div>
    {open && <ul>{failed ? <li className="muted">Could not load</li> : !kids ? <li className="skel" /> : kids.map((k) =>
      <Tree key={k} path={`${path}/${k}`} label={k} at={at} version={version} onPick={onPick} onDropOn={onDropOn} />)}</ul>}
  </li>;
}

export type Action = { label: string; icon: IconName; run: () => void; danger?: boolean };
/** Context menu at the pointer; a bottom sheet on narrow screens. */
export function Menu({ x, y, title, actions, onClose }: { x: number; y: number; title: string; actions: Action[]; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    el.style.left = `${Math.max(8, Math.min(x, window.innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(y, window.innerHeight - el.offsetHeight - 8))}px`;
  }, [x, y]);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    box.current?.querySelector("button")?.focus();
    return () => opener?.focus();
  }, []);
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); return onClose(); }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll("button")];
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
  };
  return createPortal(<div className="fm-shade" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
    <div ref={box} className="fm-menu" role="menu" aria-label={title} onKeyDown={key} onClick={(e) => e.stopPropagation()}>
      <strong>{title}</strong>
      {actions.map((a) => <button type="button" role="menuitem" key={a.label} className={a.danger ? "danger" : undefined} onClick={() => { onClose(); a.run(); }}><Icon name={a.icon} />{a.label}</button>)}
    </div>
  </div>, document.querySelector(".shell") ?? document.body);
}
