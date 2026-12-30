"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import type { Mark } from "@/lib/reading";
import { ReadingDrawer } from "./ReadingDrawer";

/** Every highlight, newest first as the API returns them, beside the Reading library. */
export function HighlightsDrawer() {
  const [marks, setMarks] = useState<Mark[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  // Loaded on each opening, so highlights made since are listed.
  const load = useCallback(() => {
    setFailed(false);
    apiFetch<{ data: Mark[] }>("/api/v1/reading/marks").then((r) => setMarks(r.data), () => setFailed(true));
  }, []);

  const q = query.trim().toLowerCase();
  const list = (marks ?? []).filter((m) => `${m.quote} ${m.note ?? ""} ${m.title}`.toLowerCase().includes(q));

  return <ReadingDrawer onOpen={load}>{(dismiss) => <>
    <input className="input" type="search" placeholder="Search highlights" aria-label="Search highlights" value={query} onChange={(e) => setQuery(e.target.value)} />
    {failed ? <p role="alert">Highlights could not be loaded. <button type="button" className="btn" onClick={load}>Try again</button></p>
      : !marks ? <p role="status">Loading…</p>
      : !list.length ? <p>{marks.length ? "No highlight matches." : "Select text in an article to highlight it."}</p>
      : <ul>{list.map((m) => <li key={m.id}>
          <Link className={`drawer-quote ${m.color}`} href={`/read/${m.bookmark_id}?h=${m.id}`} onClick={dismiss}>
            <blockquote>{m.quote}</blockquote>
            {m.note && <span>{m.note}</span>}
            <small>{m.title}</small>
          </Link>
        </li>)}</ul>}
  </>}</ReadingDrawer>;
}
