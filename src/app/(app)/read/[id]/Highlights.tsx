"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import { apiFetch } from "@/lib/api/client";
import { csrf } from "@/lib/api/real";
import { findSpan, type Mark } from "@/lib/reading";

const COLORS = ["yellow", "green", "blue", "pink"] as const;
type Pick = { quote: string; start_offset: number; end_offset: number; prefix: string; suffix: string };

function rangeAt(el: Node, start: number, length: number) {
  const range = document.createRange(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let seen = 0, begun = false;
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const next = seen + node.textContent!.length;
    if (!begun && start < next) { range.setStart(node, start - seen); begun = true; }
    if (begun && start + length <= next) { range.setEnd(node, start + length - seen); return range; }
    seen = next;
  }
  return null;
}

export function Highlights({ id, body, ready }: { id: string; body: RefObject<HTMLDivElement | null>; ready: unknown }) {
  const [marks, setMarks] = useState<Mark[]>([]);
  const [pick, setPick] = useState<Pick | null>(null);
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    const all = (await apiFetch<{ data: Mark[] }>(`/api/v1/reading/marks?bookmark=${encodeURIComponent(id)}`)).data;
    setMarks(all.filter((m) => m.bookmark_id === id));
  }, [id]);
  useEffect(() => { void load().catch(() => setProblem("Highlights could not be loaded.")); }, [load]);

  const find = useCallback((m: Mark) => {
    const el = body.current;
    const span = el ? findSpan(el.textContent ?? "", m) : null;
    return span ? rangeAt(el!, span.at, span.length) : null;
  }, [body]);
  const jump = useCallback((m: Mark) => find(m)?.startContainer.parentElement?.scrollIntoView({ block: "center" }), [find]);

  // Painted with the CSS Highlight API, so the article's elements are never rewritten.
  useEffect(() => {
    if (!ready || !("highlights" in CSS)) return;
    for (const color of COLORS) CSS.highlights.set(color, new Highlight(...marks.filter((m) => m.color === color).map(find).filter((r): r is Range => !!r)));
    return () => COLORS.forEach((c) => CSS.highlights.delete(c));
  }, [marks, ready, find]);

  const wanted = typeof window === "undefined" ? null : new URLSearchParams(location.search).get("h");
  useEffect(() => {
    const m = marks.find((x) => x.id === wanted);
    if (!m || !ready) return;
    const timer = setTimeout(() => jump(m), 700); // after the saved position is restored
    return () => clearTimeout(timer);
  }, [marks, ready, wanted, jump]);

  useEffect(() => {
    const read = () => {
      const el = body.current, sel = getSelection();
      if (!el || !sel || sel.isCollapsed || !sel.rangeCount) return setPick(null);
      const range = sel.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) return setPick(null);
      const before = document.createRange();
      before.selectNodeContents(el); before.setEnd(range.startContainer, range.startOffset);
      const raw = range.toString(), quote = raw.trim().slice(0, 5000);
      if (!quote) return setPick(null);
      const start = before.toString().length + raw.indexOf(quote), end = start + quote.length, text = el.textContent ?? "";
      setPick({ quote, start_offset: start, end_offset: end, prefix: text.slice(Math.max(0, start - 60), start), suffix: text.slice(end, end + 60) });
    };
    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, [body]);

  async function send(method: string, path: string, value: object = {}) {
    setProblem("");
    try {
      await apiFetch(`/api/v1/reading/${path}`, { method, headers: await csrf(), body: method === "DELETE" ? undefined : value });
      await load();
    } catch (e) { setProblem((e as Error).message); }
  }
  function note(m: Mark) {
    const text = window.prompt("Note", m.note ?? "");
    if (text === null) return;
    if (!text.trim()) { if (m.note_id) void send("DELETE", `annotations/${m.note_id}`); return; }
    void (m.note_id ? send("PATCH", `annotations/${m.note_id}`, { body: text }) : send("POST", `bookmarks/${id}/annotations`, { body: text, highlight_id: m.id }));
  }

  return <>
    {pick && <div className="picker" role="toolbar" aria-label="Highlight selection">
      {COLORS.map((c) => <button key={c} className={`dot ${c}`} aria-label={`Highlight ${c}`} onPointerDown={(e) => e.preventDefault()}
        onClick={() => { void send("POST", `bookmarks/${id}/highlights`, { ...pick, color: c }); getSelection()?.removeAllRanges(); setPick(null); }} />)}
    </div>}
    {problem && <p role="alert">{problem}</p>}
    {marks.length > 0 && <section className="marks">
      <h2>Highlights</h2>
      {marks.map((m) => <article key={m.id}>
        <blockquote onClick={() => jump(m)}>{m.quote}</blockquote>
        {m.note && <p>{m.note}</p>}
        {!!ready && !find(m) && <p><em>This passage is no longer in the article.</em></p>}
        <button onClick={() => jump(m)}>Show in article</button>
        <button onClick={() => note(m)}>{m.note ? "Edit note" : "Add note"}</button>
        {COLORS.filter((c) => c !== m.color).map((c) => <button key={c} className={`dot ${c}`} aria-label={`Change to ${c}`} onClick={() => void send("PATCH", `highlights/${m.id}`, { color: c })} />)}
        <button onClick={() => { if (window.confirm("Delete this highlight and its note?")) void send("DELETE", `highlights/${m.id}`); }}>Delete</button>
      </article>)}
    </section>}
  </>;
}
