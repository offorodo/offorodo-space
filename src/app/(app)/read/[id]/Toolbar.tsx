"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { placeToolbar } from "@/lib/toolbar";
import type { Mark } from "@/lib/reading";

export const COLORS = ["yellow", "green", "blue", "pink"] as const;
const SWATCH = { yellow: "#f6dd6b", green: "#8fd19a", blue: "#8ec3f0", pink: "#f2a0bd" };

export type Pick = { quote: string; start_offset: number; end_offset: number; prefix: string; suffix: string };
/** A new selection (`pick`), or an existing highlight (`id`). */
export type Target = { range: Range; id?: string; pick?: Pick };

type Props = {
  body: RefObject<HTMLDivElement | null>;
  marks: Mark[];
  find: (m: Mark) => Range | null;
  onHighlight: (t: Target, color: string) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onNote: (t: Target, text: string) => Promise<boolean>;
};

function selected(el: HTMLElement): Target | null {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0).cloneRange();
  if (!el.contains(range.commonAncestorContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(el);
  before.setEnd(range.startContainer, range.startOffset);
  const raw = range.toString(), quote = raw.trim().slice(0, 5000);
  if (!quote) return null;
  const start = before.toString().length + raw.indexOf(quote), end = start + quote.length, text = el.textContent ?? "";
  return { range, pick: { quote, start_offset: start, end_offset: end, prefix: text.slice(Math.max(0, start - 60), start), suffix: text.slice(end, end + 60) } };
}

export function Toolbar({ body, marks, find, onHighlight, onRemove, onNote }: Props) {
  const [target, setTarget] = useState<Target | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const held = useRef(false); // A press on the toolbar must not dismiss it.
  const mark = marks.find((m) => m.id === target?.id);
  const editing = draft !== null;
  const unsaved = editing && draft !== (mark?.note ?? "");

  const close = () => { setTarget(null); setDraft(null); };
  // Listeners are attached once, so they read the latest values from here.
  const now = useRef({ marks, find, editing, unsaved });
  now.current = { marks, find, editing, unsaved };

  useEffect(() => {
    let timer = 0, down = false;
    const inside = (e: Event) => e.target instanceof Node && !!bar.current?.contains(e.target);
    const read = () => {
      if (now.current.editing || held.current || down || !body.current) return;
      const found = selected(body.current);
      // A tapped highlight has no selection; it stays open until a press elsewhere.
      setTarget((was) => found ?? (was?.id ? was : null));
    };
    const later = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(read, ms); };
    const press = (e: PointerEvent) => {
      if (inside(e)) { held.current = true; return; }
      down = true;
      if (now.current.unsaved) return; // Never drop a half-written note.
      setTarget(null); setDraft(null);
    };
    const release = () => { down = false; later(10); window.setTimeout(() => { held.current = false; }, 300); };
    // Touch selection handles send no pointer events, so wait for the selection to settle.
    const changed = () => later(250);
    const tap = (e: MouseEvent) => {
      if (!body.current?.contains(e.target as Node) || (e.target as Element).closest("a") || !getSelection()?.isCollapsed || now.current.unsaved) return;
      for (const m of now.current.marks) {
        const range = now.current.find(m);
        if (range && [...range.getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) {
          setDraft(null); setTarget({ range, id: m.id }); return;
        }
      }
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { getSelection()?.removeAllRanges(); setTarget(null); setDraft(null); } };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointerup", release, true);
    document.addEventListener("pointercancel", release, true);
    document.addEventListener("selectionchange", changed);
    document.addEventListener("click", tap);
    document.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("pointercancel", release, true);
      document.removeEventListener("selectionchange", changed);
      document.removeEventListener("click", tap);
      document.removeEventListener("keydown", key);
    };
  }, [body]);

  // Follows the text through scrolling, resizing, zooming and its own change of size.
  useLayoutEffect(() => {
    if (!target) return setAt(null);
    const move = () => {
      const el = bar.current;
      if (!el) return;
      const view = window.visualViewport;
      setAt(placeToolbar(target.range.getBoundingClientRect(), { width: el.offsetWidth, height: el.offsetHeight },
        { width: view?.width ?? innerWidth, height: view?.height ?? innerHeight }, matchMedia("(pointer: coarse)").matches));
    };
    move();
    const size = new ResizeObserver(move);
    if (bar.current) size.observe(bar.current);
    window.addEventListener("scroll", move, { capture: true, passive: true });
    window.addEventListener("resize", move);
    window.visualViewport?.addEventListener("resize", move);
    return () => { size.disconnect(); window.removeEventListener("scroll", move, { capture: true }); window.removeEventListener("resize", move); window.visualViewport?.removeEventListener("resize", move); };
  }, [target]);

  // Keeps the passage visible while its note is typed and the selection is gone.
  useEffect(() => {
    if (!editing || !target || !("highlights" in CSS)) return;
    CSS.highlights.set("pending", new Highlight(target.range));
    return () => { CSS.highlights.delete("pending"); };
  }, [editing, target]);

  async function run(work: Promise<boolean>) {
    setBusy(true);
    const ok = await work;
    setBusy(false);
    if (ok) { getSelection()?.removeAllRanges(); close(); }
  }

  if (!target) return null;
  return createPortal(
    <div ref={bar} className="hl-bar" role="toolbar" aria-label="Highlight" style={at ? at : { left: 0, top: 0, visibility: "hidden" }}
      onMouseDown={(e) => { if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault(); }}>
      {!editing ? <div className="hl-row">
        {COLORS.map((c) => <button type="button" key={c} className="hl-dot" style={{ "--dot": SWATCH[c] } as React.CSSProperties} disabled={busy}
          aria-label={`Highlight ${c}`} aria-pressed={mark?.color === c} onClick={() => void run(onHighlight(target, c))} />)}
        <button type="button" onClick={() => setDraft(mark?.note ?? "")}>{mark?.note ? "Edit note" : "Add note"}</button>
        {target.id && <button type="button" disabled={busy} onClick={() => void run(onRemove(target.id!))}>Remove</button>}
      </div> : <>
        <textarea autoFocus aria-label="Note" placeholder="Write a note" maxLength={10000} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <div className="hl-row">
          <button type="button" disabled={busy || (!target.id && !draft.trim())} onClick={() => void run(onNote(target, draft.trim()))}>Save note</button>
          <button type="button" onClick={() => { getSelection()?.removeAllRanges(); close(); }}>Cancel</button>
        </div>
      </>}
    </div>, document.body);
}
