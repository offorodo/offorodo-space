"use client";
import { useEffect, useState } from "react";
import { getApi, type DashboardData } from "@/lib/api";
import { Button, Notice, Skeleton } from "./ui";

const fmtBytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e3)} KB`);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

const Sec = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="sec"><h2>{title}</h2>{children}</section>;
const Empty = ({ text }: { text: string }) => <p className="muted">{text}</p>;

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    getApi().getDashboard(c.signal).then(setData).catch(() => { if (!c.signal.aborted) setFailed(true); });
    return () => c.abort();
  }, []);

  if (failed) return <Notice>The dashboard could not load. Try refreshing.</Notice>;
  if (!data) return <><h1>Welcome back</h1><Skeleton lines={5} /></>;

  const pct = data.storage ? Math.min(100, (data.storage.usedBytes / data.storage.quotaBytes) * 100) : 0;
  return (
    <>
      <div className="head"><h1>Welcome back</h1><button type="button" className="add" aria-label="Quick capture" onClick={() => window.dispatchEvent(new Event("quick-capture"))}>+</button></div>
      <p className="muted">Here is what is in your space.</p>
      {data.source === "mock" && <Notice>Sample data. These numbers are placeholders, not your real content.</Notice>}
      <div className="grid">
        <Sec title="Papyra notes"><p className="muted">Your personal notes, journals and linked writing.</p><p><a href="https://papyra-bc48.onrender.com/" target="_blank" rel="noopener noreferrer">Open Papyra ↗</a></p></Sec>
        <Sec title="Notes"><div className="big">{data.notes.total}</div><p className="muted">{data.notes.updatedThisWeek} updated this week</p></Sec>
        {data.storage && <Sec title="Storage">{data.storage ? <><div className="big">{fmtBytes(data.storage.usedBytes)}</div>
          <div className="bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Storage used"><i style={{ width: `${pct}%` }} /></div>
          <p className="muted">of {fmtBytes(data.storage.quotaBytes)}</p></> : <Empty text="Storage usage is not available yet." />}</Sec>}
        {data.recentFiles.length > 0 && <Sec title="Recent files">{data.recentFiles.length ? data.recentFiles.map((f) => <div className="row" key={f.id}><span>{f.name}</span><span className="muted">{fmtBytes(f.sizeBytes)}</span></div>) : <Empty text="No files yet." />}</Sec>}
        {data.bookmarks.length > 0 && <Sec title="Recent bookmarks">{data.bookmarks.length ? data.bookmarks.map((b) => <div className="row" key={b.id}><a href={b.url} rel="noopener noreferrer" target="_blank">{b.title}</a></div>) : <Empty text="No bookmarks yet." />}</Sec>}
        {data.tasksDue.length > 0 && <Sec title="Tasks due soon">{data.tasksDue.length ? data.tasksDue.map((t) => <div className="row" key={t.id}><span>{t.title}</span><span className="muted">{fmtDate(t.dueAt)}</span></div>) : <Empty text="Nothing due." />}</Sec>}
        {data.activity.length > 0 && <Sec title="Recent activity">{data.activity.length ? data.activity.map((a) => <div className="row" key={a.id}><span>{a.text}</span><span className="muted">{fmtDate(a.at)}</span></div>) : <Empty text="No activity yet." />}</Sec>}
        {data.jobs && <Sec title="Background jobs">{data.jobs ? <p>{data.jobs.running} running, {data.jobs.queued} queued, {data.jobs.failed} failed</p> : <Empty text="Job status is not available yet." />}</Sec>}
        {data.backup.status !== "unknown" && <Sec title="Backups"><p>{data.backup.status === "ok" ? "Up to date" : "Out of date"}</p>
          {data.backup.lastSuccessAt && <p className="muted">Last backup {fmtDate(data.backup.lastSuccessAt)}</p>}</Sec>}
      </div>
    </>
  );
}
