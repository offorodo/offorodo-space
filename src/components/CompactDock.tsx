"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ICONS } from "@/lib/nav";
import { inOrder, useNavPrefs } from "@/lib/navPrefs";
import { Icon } from "./icons";
import { toggleTheme } from "@/lib/theme";
import { hintFor } from "@/lib/shortcuts";
import { Lock, useAccess } from "./Access";

const PATHS = {
  add: "M12 5v14M5 12h14",
  notes: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5",
  projects: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  bookmarks: "M7 3h10a1 1 0 0 1 1 1v17l-6-4-6 4V4a1 1 0 0 1 1-1z",
  library: "M4 4h4v16H4zM10 4h4v16h-4zM16 5.5l3.6-1 3 14.6-3.6 1z",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  exit: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 4v16M13 9l3 3-3 3",
};
const Glyph = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const EDGE = 12;
type Pos = { x: number; y: number };

export function CompactDock({ path, onExpand, onSignOut }: { path: string; onExpand: () => void; onSignOut: () => void }) {
  const router = useRouter();
  const { guest, can } = useAccess();
  const prefs = useNavPrefs();
  const pinned = inOrder(prefs.order).filter((n) => prefs.dock.includes(n.href));
  const reading = path.startsWith("/read/");
  const glyphs: Record<string, string> = PATHS;
  const box = useRef<HTMLDivElement>(null);
  const grab = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [pos, setPos] = useState<Pos>({ x: 0.5, y: 1 });
  const [at, setAt] = useState<{ left: number; top: number }>();
  const [upright, setUpright] = useState(false);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [size, setSize] = useState(0);

  useEffect(() => {
    try { const p = JSON.parse(localStorage.getItem("nav:pos") ?? ""); if (Number.isFinite(p.x) && Number.isFinite(p.y)) setPos(p); } catch { /* first visit */ }
    const resize = () => setSize(window.innerWidth + window.innerHeight);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => setOpen(false), [path]);

  // x and y are fractions of the free space, so the dock stays on screen at any size.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || dragging) return;
    setUpright(window.innerWidth > 640 && (pos.x === 0 || pos.x === 1));
    const free = () => ({ left: EDGE + pos.x * (window.innerWidth - el.offsetWidth - EDGE * 2), top: EDGE + pos.y * (window.innerHeight - el.offsetHeight - EDGE * 2) });
    setAt(free());
  }, [pos, upright, size, dragging, prefs]);

  function move(next: Pos) {
    setPos(next);
    try { localStorage.setItem("nav:pos", JSON.stringify(next)); } catch { /* storage blocked */ }
  }
  function down(e: React.PointerEvent) {
    const r = box.current!.getBoundingClientRect();
    dragged.current = false;
    grab.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY, moved: false };
  }
  // Listen on the window: a fast mouse leaves the pill before the drag has started.
  useEffect(() => {
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointermove", drag); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  });
  function drag(e: PointerEvent) {
    const g = grab.current;
    if (!g) return;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 6) return;
      g.moved = true; setDragging(true); setOpen(false);
    }
    setAt({ left: e.clientX - g.dx, top: e.clientY - g.dy });
  }
  function up() {
    const g = grab.current;
    grab.current = null;
    if (!g?.moved) return;
    dragged.current = true; setDragging(false);
    const el = box.current!;
    const r = el.getBoundingClientRect();
    const clamp = (n: number) => Math.min(Math.max(n, 0), 1);
    let x = clamp((r.left - EDGE) / (window.innerWidth - el.offsetWidth - EDGE * 2));
    if (r.left < 72) x = 0; else if (window.innerWidth - r.right < 72) x = 1;
    move({ x, y: clamp((r.top - EDGE) / (window.innerHeight - el.offsetHeight - EDGE * 2)) });
  }
  /** Arrow keys move the dock for people who do not drag. */
  function keys(e: React.KeyboardEvent) {
    if (e.key === "Escape") return setOpen(false);
    if (!e.altKey || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const step = (v: number, n: number) => Math.min(Math.max(v + n, 0), 1);
    move({ x: step(pos.x, e.key === "ArrowLeft" ? -0.5 : e.key === "ArrowRight" ? 0.5 : 0), y: step(pos.y, e.key === "ArrowUp" ? -0.25 : e.key === "ArrowDown" ? 0.25 : 0) });
  }

  const [thumb, setThumb] = useState<{ x: number; y: number }>();
  useLayoutEffect(() => {
    const on = box.current?.querySelector<HTMLElement>("nav button[data-on]");
    setThumb(on ? { x: on.offsetLeft, y: on.offsetTop } : undefined);
  }, [path, open, upright, size, prefs]);
  const side = `${pos.y > 0.5 ? "above" : "below"} ${pos.x > 0.5 ? "from-right" : "from-left"}`;

  return <div ref={box} className={`dock${upright ? " upright" : ""}${dragging ? " dragging" : ""}`} style={at ?? { visibility: "hidden" }}
    onPointerDown={down} onKeyDown={keys}
    onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } }}>
    <nav aria-label="Compact navigation. Drag, or use Alt and arrow keys, to move.">
      {thumb && <i className="dock-thumb" style={{ translate: `${thumb.x}px ${thumb.y}px` }} />}
      <span className="dock-grip" title="Drag to move" />
      {reading
        ? <button type="button" title="Highlights" aria-label="Highlights" onClick={() => { setOpen(false); window.dispatchEvent(new Event("toggle-highlights")); }}><Icon name="highlight" /></button>
        : <button type="button" title="Add" aria-label="Add" onClick={() => { setOpen(false); window.dispatchEvent(new Event("quick-capture")); }}><Glyph d={PATHS.add} /></button>}
      {pinned.map(({ href, label }) => <button type="button" key={href} title={hintFor(href) ? `${label} (${hintFor(href)})` : label} aria-label={label} data-on={!open && path.startsWith(href) || undefined} onClick={() => { setOpen(false); router.push(href); }}><Glyph d={glyphs[href.slice(1)] ?? ICONS[href]!} />{!can(href.slice(1)) && <Lock />}</button>)}
      <span className="dock-rule" />
      <button type="button" title="More" aria-label="More features" aria-expanded={open} data-on={open || undefined} onClick={() => setOpen(!open)}><Glyph d={PATHS.more} /></button>
      <button type="button" title="Exit compact mode" aria-label="Exit compact mode" onClick={onExpand}><Glyph d={PATHS.exit} /></button>
    </nav>
    {open && <div className={`dock-panel ${side}`} onPointerDown={(e) => e.stopPropagation()}>
      {inOrder(prefs.order).filter((n) => !prefs.dock.includes(n.href)).map((n) => <Link key={n.href} href={n.href} aria-current={path.startsWith(n.href) ? "page" : undefined} onClick={() => setOpen(false)}>{n.label}{!can(n.href.slice(1)) ? <Lock /> : hintFor(n.href) && <kbd aria-hidden="true">{hintFor(n.href)}</kbd>}</Link>)}
      <hr />
      {!guest && <button type="button" onClick={() => { setOpen(false); window.dispatchEvent(new Event("command-palette")); }}>Search</button>}
      <button type="button" onClick={toggleTheme}>Light or dark</button>
      <button type="button" onClick={() => { setOpen(false); window.dispatchEvent(new Event("shortcut-help")); }}>Shortcuts <kbd>?</kbd></button>
      <button type="button" onClick={onSignOut}>Sign out</button>
    </div>}
  </div>;
}
