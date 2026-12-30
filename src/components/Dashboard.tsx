"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, getApi, type Activity, type ApiStatus, type Overview } from "@/lib/api";
import { describeActivity, fmtBytes, fmtWhen } from "@/lib/format";
import { Button, Notice, Skeleton } from "./ui";
import { Icon } from "./icons";

/** Counts up to the value when it first appears. */
function Count({ to }: { to: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const done = Math.min((now - start) / 900, 1);
      setShown(Math.round(to * (1 - (1 - done) ** 3)));
      if (done < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <>{shown}</>;
}

export function Dashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [status, setStatus] = useState<ApiStatus | null | "down">(null);
  const [failed, setFailed] = useState("");
  const [hello, setHello] = useState("Welcome back");

  useEffect(() => {
    const c = new AbortController();
    const hour = new Date().getHours();
    setHello(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
    getApi().getOverview(c.signal).then(setData).catch((e) => { if (!c.signal.aborted) setFailed(e instanceof ApiError ? `${e.status || "no response"}: ${e.message}` : "unknown error"); });
    getApi().getActivity(c.signal).then(setActivity).catch(() => {});
    getApi().getStatus(c.signal).then(setStatus).catch(() => { if (!c.signal.aborted) setStatus("down"); });
    return () => c.abort();
  }, []);

  const healthy = status && status !== "down" && status.database === "connected";
  const stats = data && [
    { label: "Projects", icon: "code" as const, value: data.counts.projects, note: `${data.counts.public_projects} public`, href: "/projects" },
    { label: "Notes", icon: "edit" as const, value: data.counts.notes, note: `${fmtBytes(data.counts.note_bytes)} stored`, href: "/notes" },
    { label: "Bookmarks", icon: "link" as const, value: data.counts.bookmarks, note: "Saved links", href: "/bookmarks" },
    { label: "Collections", icon: "dashboard" as const, value: data.counts.collections, note: "Grouped items", href: "/collections" },
  ];

  return <div className="dash">
    <h1>{hello}</h1>
    <p className="muted"><span className={`dot ${status === null ? "" : healthy ? "ok" : "bad"}`} />{status === null ? "Checking services…" : healthy ? "API and database are healthy" : "The API or database is not responding"}</p>
    <div className="quick">
      <Button primary onClick={() => window.dispatchEvent(new Event("quick-capture"))}><Icon name="plus" />Quick capture</Button>
      <Link className="btn" href="/projects"><Icon name="code" />Manage projects</Link>
      <Link className="btn" href="/admin?tab=homepage"><Icon name="home" />Edit homepage</Link>
      <a className="btn" href="/" target="_blank" rel="noopener"><Icon name="globe" />View site</a>
    </div>
    {failed && <Notice>The overview could not load ({failed}).</Notice>}
    {!!data?.failed_logins_7d && <Notice>{data.failed_logins_7d} failed sign-in attempt{data.failed_logins_7d === 1 ? "" : "s"} in the last 7 days. <Link href="/settings">Review security</Link></Notice>}
    {!data && !failed && <Skeleton lines={5} />}
    {stats && <div className="stats">{stats.map((s) => <Link key={s.label} className="stat" href={s.href}><i><Icon name={s.icon} /></i><span>{s.label}</span><strong><Count to={s.value} /></strong><small>{s.note}</small></Link>)}</div>}
    {data && <div className="grid">
      <section className="sec"><h2>Recently edited</h2>
        {data.recent.length ? data.recent.map((r) => <Link className="row" key={`${r.type}:${r.id}`} href={r.type === "project" ? `/projects?open=${encodeURIComponent(r.id)}` : `/${r.type}s`}><span>{r.title}</span><span className="muted">{r.type} · {fmtWhen(r.updated_at)}</span></Link>) : <p className="muted">Nothing yet. Press Space to capture something.</p>}
      </section>
      <section className="sec"><h2>Recent activity</h2>
        {activity.length ? activity.slice(0, 8).map((a) => <div className="row" key={a.id}><span>{describeActivity(a.action)}</span><span className="muted">{fmtWhen(a.created_at)}</span></div>) : <p className="muted">No activity recorded yet.</p>}
      </section>
    </div>}
  </div>;
}
