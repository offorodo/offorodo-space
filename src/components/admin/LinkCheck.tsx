"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getApi } from "@/lib/api";
import { Button, Notice } from "../ui";

type Result = { id: string; title: string; url: string; href: string; state: "ok" | "broken" | "unknown"; detail: string };

export function LinkCheck() {
  const [results, setResults] = useState<Result[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stop = useRef(new AbortController());
  useEffect(() => () => stop.current.abort(), []);

  async function run() {
    stop.current = new AbortController();
    const { signal } = stop.current;
    setBusy(true); setError(""); setResults([]); setTotal(null);
    try {
      const [projects, bookmarks] = await Promise.all([getApi().getProjects(signal), getApi().getBookmarks(signal)]);
      const queue = [...projects.map((x) => ({ ...x, href: "/projects" })), ...bookmarks.map((x) => ({ ...x, href: "/bookmarks" }))];
      setTotal(queue.length);
      const worker = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          const { id, title, url, href } = item;
          let found: Pick<Result, "state" | "detail"> = { state: "unknown", detail: "The check did not run" };
          try {
            const res = await fetch(`/link-preview?check=1&url=${encodeURIComponent(url)}`, { signal });
            if (res.ok) found = await res.json();
          } catch { if (signal.aborted) return; }
          setResults((all) => [...all, { id, title, url, href, ...found }]);
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
    } catch { if (!signal.aborted) setError("Could not load your links."); }
    setBusy(false);
  }

  const order = { broken: 0, unknown: 1, ok: 2 };
  const problems = results.filter((r) => r.state !== "ok").sort((a, b) => order[a.state] - order[b.state]);
  const count = (state: Result["state"]) => results.filter((r) => r.state === state).length;
  return <>
    <p className="muted">Visits every project and bookmark link and lists the ones that need a look.</p>
    <div className="quick after">
      <Button primary disabled={busy} onClick={() => void run()}>{busy ? "Checking…" : total === null ? "Check links" : "Check again"}</Button>
      {busy && <Button onClick={() => { stop.current.abort(); setBusy(false); }}>Stop</Button>}
    </div>
    {error && <Notice>{error}</Notice>}
    {total !== null && <div className="progress" role="status">
      <progress max={total || 1} value={results.length} />
      <span className="muted">{results.length} of {total} checked · {count("broken")} broken · {count("unknown")} unverified</span>
    </div>}
    <ul className="list">{problems.map((r) => <li className="item" key={r.id}>
      <span className="grow"><strong><span className={`dot ${r.state === "broken" ? "bad" : ""}`} />{r.title}</strong>
        <small className="muted">{r.state === "broken" ? "Broken" : "Unverified"} · {r.detail} · {r.url}</small></span>
      <span className="inline-actions"><a className="btn" href={r.url} target="_blank" rel="noopener noreferrer">Open ↗</a>
        <Link className="btn" href={`${r.href}?q=${encodeURIComponent(r.title)}`}>Fix</Link></span>
    </li>)}</ul>
    {total !== null && !busy && results.length === total && !problems.length && <p className="muted">Every link answered.</p>}
  </>;
}
