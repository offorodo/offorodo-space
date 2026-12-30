"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getApi, type SearchHit } from "@/lib/api";
import { NAV } from "@/lib/nav";
import { toggleTheme } from "@/lib/theme";

type Command = { key: string; label: string; hint: string; run: () => void };

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((v) => !v); }
    };
    const show = () => setOpen(true);
    window.addEventListener("keydown", key);
    window.addEventListener("command-palette", show);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("command-palette", show); };
  }, []);

  useEffect(() => { if (!open) { setQuery(""); setHits([]); setFailed(false); } }, [open]);

  useEffect(() => {
    setActive(0); setFailed(false);
    if (!open || !query.trim()) { setHits([]); return; }
    const c = new AbortController();
    const timer = window.setTimeout(() => {
      getApi().search(query, c.signal).then(setHits).catch(() => { if (!c.signal.aborted) setFailed(true); });
    }, 200);
    return () => { window.clearTimeout(timer); c.abort(); };
  }, [open, query]);

  if (!open) return null;

  function go(href: string, find = "") {
    router.push(find ? `${href}?q=${encodeURIComponent(find)}` : href);
    window.dispatchEvent(new CustomEvent("palette-find", { detail: find }));
  }
  const needle = query.trim().toLowerCase();
  const commands: Command[] = [
    { key: "capture", label: "Quick capture", hint: "Action", run: () => window.dispatchEvent(new Event("quick-capture")) },
    { key: "homepage", label: "Edit homepage", hint: "Go to", run: () => router.push("/admin?tab=homepage") },
    { key: "shortcuts", label: "Keyboard shortcuts", hint: "?", run: () => window.dispatchEvent(new Event("shortcut-help")) },
    { key: "theme", label: "Switch theme", hint: "Action", run: toggleTheme },
    ...NAV.map((n) => ({ key: n.href, label: n.label, hint: "Go to", run: () => go(n.href) })),
  ].filter((c) => c.label.toLowerCase().includes(needle));
  const all: Command[] = [
    ...commands,
    ...hits.map((h) => ({ key: `${h.type}:${h.id}`, label: h.title, hint: h.type, run: () => go(`/${h.type}s`, h.type === "project" || h.type === "bookmark" ? h.title : "") })),
  ];

  function choose(command: Command | undefined) {
    if (!command) return;
    setOpen(false);
    command.run();
  }

  return <div className="scrim top" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
    <section role="dialog" aria-modal="true" aria-label="Command palette" className="dialog palette">
      <input className="input" autoFocus placeholder="Search or type a command" value={query} onChange={(e) => setQuery(e.target.value)}
        role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={all[active] ? `cmd-${active}` : undefined} aria-label="Search or type a command"
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          else if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, all.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); choose(all[active]); }
          else if (e.key === "Tab") e.preventDefault();
        }} />
      <ul id="palette-list" role="listbox">
        {all.map((c, i) => <li key={c.key} id={`cmd-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => choose(c)}>
          <span>{c.label}</span><small>{c.hint}</small>
        </li>)}
      </ul>
      {failed && <p className="muted">Search is not available right now.</p>}
      {!failed && !all.length && <p className="muted">Nothing found.</p>}
    </section>
  </div>;
}
