"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Markdown } from "./Markdown";
import { IconButton } from "./icons";
import { Button } from "./ui";
import { getApi } from "@/lib/api";
import type { Mark } from "@/lib/api/types";
import { locate } from "@/lib/reader";

/** The range covering `length` characters of the element's text from `start`. */
function rangeAt(root: HTMLElement, start: number, length: number) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let seen = 0, open = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = seen + node.textContent!.length;
    if (!open && start < next) { range.setStart(node, start - seen); open = true; }
    if (open && start + length <= next) { range.setEnd(node, start + length - seen); return range; }
    seen = next;
  }
  return null;
}
/** Where a point in the element falls in its text. */
function offsetOf(root: HTMLElement, node: Node, offset: number) {
  const before = document.createRange();
  before.setStart(root, 0);
  before.setEnd(node, offset);
  return before.toString().length;
}
const find = (root: HTMLElement, mark: Pick<Mark, "quote" | "start">) => {
  const at = locate(root.textContent ?? "", mark.quote, mark.start);
  return at < 0 ? null : rangeAt(root, at, mark.quote.length);
};
const show = (range: Range | null) => range?.startContainer.parentElement?.scrollIntoView({ block: "center" });

/** A note to read: select text to highlight it, write beside highlights, and save your place. */
export function Reader({ noteId, source, readOnly }: { noteId: string; source: string; readOnly?: boolean }) {
  const body = useRef<HTMLDivElement>(null);
  const [marks, setMarks] = useState<Mark[] | null>(null);
  const [picked, setPicked] = useState<{ start: number; quote: string } | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getApi().getMarks(noteId, controller.signal).then((found) => {
      setMarks(found);
      const place = found.find((m) => m.kind === "place");
      if (place && body.current) show(find(body.current, place));
    }).catch(() => { if (!controller.signal.aborted) setStatus("Highlights are unavailable right now."); });
    return () => controller.abort();
  }, [noteId]);

  // Highlights are painted over the text, so the note itself is never altered.
  useEffect(() => {
    const root = body.current;
    if (!root || typeof Highlight === "undefined") return;
    const ranges = (marks ?? []).filter((m) => m.kind === "highlight").flatMap((m) => find(root, m) ?? []);
    CSS.highlights.set("reader", new Highlight(...ranges));
    return () => { CSS.highlights.delete("reader"); };
  }, [marks, source]);

  useEffect(() => {
    const changed = () => {
      const root = body.current, selection = window.getSelection();
      if (!root || !selection || selection.isCollapsed || !selection.rangeCount) return setPicked(null);
      const range = selection.getRangeAt(0);
      if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return setPicked(null);
      const quote = range.toString().slice(0, 1000);
      setPicked(quote.trim() ? { start: offsetOf(root, range.startContainer, range.startOffset), quote } : null);
    };
    document.addEventListener("selectionchange", changed);
    return () => document.removeEventListener("selectionchange", changed);
  }, []);

  const run = useCallback(async (action: () => Promise<void>, done: string) => {
    try { await action(); setStatus(done); } catch { setStatus("That did not save. Try again."); }
  }, []);
  const highlight = () => picked && run(async () => {
    const mark = await getApi().addMark(noteId, { kind: "highlight", ...picked });
    setMarks((old) => [...(old ?? []), mark].sort((a, b) => a.start - b.start));
    window.getSelection()?.removeAllRanges();
  }, "Highlighted");
  const savePlace = () => {
    const root = body.current;
    const top = root?.closest(".dialog")?.getBoundingClientRect().top ?? 0;
    const block = Array.from(root?.children ?? []).find((x) => x.getBoundingClientRect().bottom > top + 60);
    if (!root || !block?.textContent?.trim()) return;
    void run(async () => {
      const mark = await getApi().addMark(noteId, { kind: "place", start: offsetOf(root, block, 0), quote: block.textContent!.slice(0, 80) });
      setMarks((old) => [...(old ?? []).filter((m) => m.kind !== "place"), mark]);
    }, "Place saved");
  };
  const remove = (mark: Mark) => run(async () => {
    await getApi().deleteMark(mark.id);
    setMarks((old) => (old ?? []).filter((m) => m.id !== mark.id));
  }, "Removed");
  const write = (mark: Mark, note: string) => note !== mark.note && run(async () => {
    await getApi().updateMark(mark.id, note);
    setMarks((old) => (old ?? []).map((m) => m.id === mark.id ? { ...m, note } : m));
  }, "Note saved");

  const highlights = (marks ?? []).filter((m) => m.kind === "highlight");
  const place = marks?.find((m) => m.kind === "place");
  return <div className="reader">
    <div className="reader-bar">
      {marks && <>
        {/* preventDefault keeps the text selected while the button is pressed. */}
        {!readOnly && <>
          <button type="button" className="btn" disabled={!picked} onPointerDown={(e) => e.preventDefault()} onClick={() => void highlight()}>Highlight</button>
          <Button onClick={savePlace}>Save place</Button>
        </>}
        {place && <Button onClick={() => body.current && show(find(body.current, place))}>Go to place</Button>}
      </>}
      <span className="muted" role="status">{status}</span>
    </div>
    <div className="note-body" ref={body}><Markdown source={source} rich /></div>
    {!!highlights.length && <details className="reader-marks">
      <summary>Highlights ({highlights.length})</summary>
      <ul>{highlights.map((m) => <li key={m.id}>
        <button type="button" className="reader-quote" onClick={() => body.current && show(find(body.current, m))}>{m.quote}</button>
        {!readOnly && <IconButton icon="trash" label="Remove highlight" className="danger" onClick={() => void remove(m)} />}
        {readOnly ? m.note && <p className="muted">{m.note}</p> : <textarea className="input" rows={2} maxLength={2000} aria-label={`Your note on: ${m.quote.slice(0, 60)}`} placeholder="Add a note" defaultValue={m.note} onBlur={(e) => void write(m, e.target.value)} />}
        {!source.includes(m.quote) && body.current && !find(body.current, m) && <small className="muted">This text is no longer in the note.</small>}
      </li>)}</ul>
    </details>}
  </div>;
}
