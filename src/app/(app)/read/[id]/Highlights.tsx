"use client";

import { askText } from "@/components/ask";
import { useCallback, useEffect, useState, type RefObject } from "react";
import { apiFetch } from "@/lib/api/client";
import { csrf } from "@/lib/api/real";
import { ReadingDrawer } from "@/components/ReadingDrawer";
import { findSpan, type Mark } from "@/lib/reading";
import { COLORS, Toolbar, type Target } from "./Toolbar";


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

export function Highlights({ id, body, ready, slot, readOnly }: { id: string; body: RefObject<HTMLDivElement | null>; ready: unknown; slot: Element | null; readOnly?: boolean }) {
  const [marks, setMarks] = useState<Mark[]>([]);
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

  async function send(method: string, path: string, value: object = {}): Promise<{ id: string } | null> {
    setProblem("");
    try {
      const done = await apiFetch<{ data: { id: string } }>(`/api/v1/reading/${path}`, { method, headers: await csrf(), body: method === "DELETE" ? undefined : value });
      await load();
      return done.data;
    } catch (e) { setProblem((e as Error).message); return null; }
  }

  // What the floating toolbar can do. Each returns false if nothing was saved.
  const highlight = async (target: Target, color: string) => target.id
    ? !!await send("PATCH", `highlights/${target.id}`, { color })
    : !!await send("POST", `bookmarks/${id}/highlights`, { ...target.pick, color });
  const remove = async (markId: string) => !!await send("DELETE", `highlights/${markId}`);
  async function annotate(target: Target, text: string) {
    const mark = marks.find((m) => m.id === target.id);
    if (mark?.note_id) return !!await send(text ? "PATCH" : "DELETE", `annotations/${mark.note_id}`, { body: text });
    if (!text) return true;
    if (!target.id) {
      const made = await send("POST", `bookmarks/${id}/highlights`, { ...target.pick, color: "yellow" });
      if (!made) return false;
      target.id = made.id; // A retry must not highlight the passage twice.
    }
    return !!await send("POST", `bookmarks/${id}/annotations`, { body: text, highlight_id: target.id });
  }
  async function note(m: Mark) {
    const text = await askText("Note", m.note ?? "");
    if (text === null) return;
    if (!text.trim()) { if (m.note_id) void send("DELETE", `annotations/${m.note_id}`); return; }
    void (m.note_id ? send("PATCH", `annotations/${m.note_id}`, { body: text }) : send("POST", `bookmarks/${id}/annotations`, { body: text, highlight_id: m.id }));
  }

  return <>
    {!readOnly && <Toolbar body={body} marks={marks} find={find} onHighlight={highlight} onRemove={remove} onNote={annotate} />}
    {problem && <p role="alert">{problem}</p>}
    <ReadingDrawer slot={slot}>{(dismiss) => <>
      {problem && <p role="alert">{problem}</p>}
      {!marks.length && <p>Select text in the article to highlight it.</p>}
      {marks.map((m) => <article key={m.id} className={m.color}>
        <blockquote onClick={() => { dismiss(); jump(m); }}>{m.quote}</blockquote>
        {m.note && <p>{m.note}</p>}
        {!!ready && !find(m) && <p><em>This passage is no longer in the article.</em></p>}
        <button onClick={() => { dismiss(); jump(m); }}>Show in article</button>
        {!readOnly && <><button onClick={() => void note(m)}>{m.note ? "Edit note" : "Add note"}</button>
        {COLORS.filter((c) => c !== m.color).map((c) => <button key={c} className={`dot ${c}`} aria-label={`Change to ${c}`} onClick={() => void send("PATCH", `highlights/${m.id}`, { color: c })} />)}
        <button onClick={() => void send("DELETE", `highlights/${m.id}`)}>Delete</button></>}
      </article>)}
    </>}</ReadingDrawer>
  </>;
}
