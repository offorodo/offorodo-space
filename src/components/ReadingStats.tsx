"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { bytes, duration, heatmap, storageLevel, type Stats, type Usage } from "@/lib/stats";
import "./reading.css";

type Session = { id: string; bookmark_id: string; started_at: string; active_seconds: number; title: string };
const get = async <T,>(path: string) => (await apiFetch<{ data: T }>(`/api/v1/reading/${path}`)).data;
const WARNINGS = { near: "Getting close to the limit.", critical: "Almost full.", full: "Full. New articles cannot be stored; bookmarks still save." };

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const level = storageLevel(used, limit);
  return <div>
    <label>{label}: {bytes(used)} of {bytes(limit)}<meter min={0} max={limit} low={limit * 0.8} high={limit * 0.95} optimum={0} value={used} /></label>
    {level !== "ok" && <p role="alert">{WARNINGS[level]}</p>}
  </div>;
}

export function ReadingStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [history, setHistory] = useState<Session[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [blob, setBlob] = useState<{ used: number; limit: number | null } | string | null>(null);
  const [problem, setProblem] = useState("");
  const offset = -new Date().getTimezoneOffset();
  // Open the heatmap on the most recent weeks.
  const latest = useCallback((el: HTMLDivElement | null) => { if (el) el.scrollLeft = el.scrollWidth; }, []);

  const more = useCallback(async (before: string | null) => {
    const page = await get<{ items: Session[]; next: string | null }>(`history${before ? `?before=${encodeURIComponent(before)}` : ""}`);
    setHistory((h) => before ? [...h, ...page.items] : page.items);
    setNext(page.next);
  }, []);
  const load = useCallback(async () => {
    setProblem("");
    try {
      const [s] = await Promise.all([get<Stats>(`stats?offset=${offset}`), more(null)]);
      setStats(s);
    } catch (e) { setProblem((e as Error).message); }
    // Storage is secondary: its failure must not hide the statistics.
    get<Usage>("usage").then(setUsage, () => {});
  }, [more, offset]);
  useEffect(() => { void load(); }, [load]);

  // Listing the store is a metered Blob operation, so it runs only on request.
  async function measure() {
    setBlob("Measuring…");
    try {
      const res = await fetch("/blob/upload", { credentials: "include" });
      if (!res.ok) throw new Error();
      setBlob(await res.json());
    } catch { setBlob("Blob could not be reached. Your bookmarks are not affected."); }
  }

  const head = <><div className="head"><h1>Activity</h1><Link className="btn" href="/reading">← Reading</Link></div></>;
  if (!stats) return <section className="shelf">{head}{problem ? <><p role="alert">{problem}</p><button type="button" className="btn" onClick={() => void load()}>Try again</button></> : <p role="status">Counting…</p>}</section>;

  const t = stats.totals;
  const today = new Date(Date.now() + offset * 60_000).toISOString().slice(0, 10);
  const cells = heatmap(stats.days, today);
  const active = cells.filter((c) => c.level).reverse();
  const describe = (c: (typeof cells)[number]) => `${c.day}: ${duration(c.seconds)} read, ${c.finished} finished`;

  return <section className="shelf">
    {head}
    <dl className="totals">
      {([["Saved", t.saved], ["Unread", t.unread], ["Reading", t.reading], ["Finished", t.finished], ["Time read", duration(t.seconds)]] as const)
        .map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
    <small className="muted">{t.measured_since ? `Time is measured since ${new Date(t.measured_since).toLocaleDateString()}. Nothing earlier is estimated.` : "No reading time measured yet. Open an article and it starts counting."}</small>

    <div className="panel-card"><h2>Past year</h2>
    <div ref={latest} className="heat" role="img" aria-label={`${active.length} days with reading in the past year`}>
      {cells.map((c) => <span key={c.day} className={`l${c.level}`} title={describe(c)} />)}
    </div>
    {active.length > 0 && <details><summary>Daily activity ({active.length} days)</summary><ul>{active.map((c) => <li key={c.day}>{describe(c)}</li>)}</ul></details>}

    </div>
    <div className="panel-card"><h2>By month</h2>
    {stats.months.length ? <table><thead><tr><th>Month</th><th>Time read</th><th>Finished</th></tr></thead>
      <tbody>{[...stats.months].reverse().map((m) => <tr key={m.month}><td>{m.month}</td><td>{duration(m.seconds)}</td><td>{m.finished}</td></tr>)}</tbody></table> : <p>Nothing yet.</p>}

    </div>
    <div className="panel-card"><h2>Completed</h2>
    {stats.completed.length ? <ul>{stats.completed.map((c) => <li key={c.bookmark_id}><Link href={`/read/${c.bookmark_id}`}>{c.title}</Link> <small>{new Date(c.finished_at).toLocaleDateString()}</small></li>)}</ul> : <p>Finish an article and it appears here.</p>}

    </div>
    <div className="panel-card"><h2>History</h2>
    {history.length ? <ul>{history.map((s) => <li key={s.id}><Link href={`/read/${s.bookmark_id}`}>{s.title}</Link> <small>{new Date(s.started_at).toLocaleString()} · {duration(s.active_seconds)}</small></li>)}</ul> : <p>No reading sessions yet.</p>}
    {next && <button type="button" className="btn" onClick={() => void more(next).catch((e) => setProblem((e as Error).message))}>Show older</button>}

    </div>
    <div className="panel-card"><h2>Storage</h2>
    {usage ? <>
      {usage.configured ? <Meter label="Articles in Blob" used={usage.used} limit={usage.limit} /> : <p role="alert">Article storage is not configured.</p>}
      {usage.database_used != null && <Meter label="D1 database" used={usage.database_used} limit={usage.database_limit} />}
    </> : <p>Storage figures are unavailable right now.</p>}
    {blob && typeof blob !== "string" ? <Meter label="Whole Blob store" used={blob.used} limit={blob.limit ?? 1e9} />
      : <p><button type="button" className="btn" onClick={() => void measure()} disabled={blob === "Measuring…"}>Measure the whole Blob store</button> {blob}</p>}
    <small>Transfer and operation counts are not available to the app; check Storage usage in the Vercel dashboard.</small>
    </div>
    {problem && <p role="alert">{problem}</p>}
  </section>;
}
