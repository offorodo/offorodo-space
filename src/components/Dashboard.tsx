"use client";
import { useStored } from "./useStored";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, getApi, type Activity, type ApiStatus, type Overview } from "@/lib/api";
import { describeActivity, fmtBytes, fmtWhen } from "@/lib/format";
import { Button, Notice, Skeleton } from "./ui";
import { Icon } from "./icons";
import { OverviewSections } from "./OverviewSections";
import { UsagePanel } from "./UsagePanel";
import "./overview.css";

/** Events per day over the last week. The API returns the newest 200 events. */
function Week({ activity }: { activity: Activity[] }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - 6 + i);
    return { d, n: activity.filter((a) => new Date(a.created_at).toDateString() === d.toDateString()).length };
  });
  const max = Math.max(1, ...days.map((x) => x.n));
  const avg = days.reduce((t, x) => t + x.n, 0) / 7;
  return <section className="ov-card ov-wide"><h2>Activity</h2>
    <p className="ov-big">{Math.round(avg)}<small> events a day, on average</small></p>
    <div className="ov-chart">
      <hr style={{ bottom: `calc(22px + ${avg / max} * (100% - 22px))` }} />
      {days.map(({ d, n }) => <div key={d.toISOString()} title={`${n} events`}><p><i style={{ height: `${(n / max) * 100}%` }} /></p><span>{d.toLocaleDateString(undefined, { weekday: "short" })}</span></div>)}
    </div>
  </section>;
}

export function Dashboard() {
  const [data, setData] = useStored<Overview | null>("overview", null);
  const [activity, setActivity] = useStored<Activity[] | null>("activity", null);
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
  }, [setData, setActivity]);

  const healthy = status && status !== "down" && status.database === "connected";
  const n = data?.counts;
  const kinds = n && ([
    { key: "project", label: "Projects", value: n.projects, note: `${n.public_projects} public` },
    { key: "note", label: "Notes", value: n.notes, note: `${fmtBytes(n.note_bytes)} stored` },
    { key: "bookmark", label: "Bookmarks", value: n.bookmarks, note: "saved links" },
    { key: "collection", label: "Collections", value: n.collections, note: "grouped items" },
  ] as const);
  const total = (kinds ?? []).reduce((t, k) => t + k.value, 0);
  const share = n?.projects ? Math.round((n.public_projects / n.projects) * 100) : 0;

  return <div className="ov">
    <header>
      <div><p className="muted">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p><h1>{hello}</h1>
        <p className="muted"><span className={`dot ${status === null ? "" : healthy ? "ok" : "bad"}`} />{status === null ? "Checking services…" : healthy ? "API and database are healthy" : "The API or database is not responding"}</p></div>
      <nav>
        <Button primary onClick={() => window.dispatchEvent(new Event("quick-capture"))}><Icon name="plus" />Quick capture</Button>
        <Link className="btn" href="/projects"><Icon name="code" />Manage projects</Link>
        <Link className="btn" href="/admin?tab=homepage"><Icon name="home" />Edit homepage</Link>
        <a className="btn" href="/" target="_blank" rel="noopener"><Icon name="globe" />View site</a>
      </nav>
    </header>
    {failed && <Notice>The overview could not load ({failed}).</Notice>}
    {!!data?.failed_logins_7d && <Notice>{data.failed_logins_7d} failed sign-in attempt{data.failed_logins_7d === 1 ? "" : "s"} in the last 7 days. <Link href="/settings">Review security</Link></Notice>}
    {!data && !failed && <Skeleton lines={5} />}
    {data && kinds && <div className="ov-grid">
      <section className="ov-card ov-full"><h2>Library</h2>
        <p className="ov-big">{total}<small> items</small></p>
        <div className="ov-meter" aria-hidden="true">{kinds.map((k) => k.value > 0 && <i key={k.key} className={`k-${k.key}`} style={{ flexGrow: k.value }} />)}</div>
        <div className="ov-kinds">{kinds.map((k) => <Link key={k.key} className={`k-${k.key}`} href={`/${k.key}s`}><span>{k.label}</span><strong>{k.value}</strong><small>{k.note}</small></Link>)}</div>
      </section>
      <OverviewSections />
      {activity && <Week activity={activity} />}
      <section className="ov-card"><h2>Visibility</h2>
        <svg className="ov-ring" viewBox="0 0 120 120" role="img" aria-label={`${share}% of projects are public`}>
          <circle cx="60" cy="60" r="48" />
          {share > 0 && <circle className="on" cx="60" cy="60" r="48" pathLength="100" strokeDasharray={`${share} 100`} />}
          <text x="60" y="69">{share}%</text>
        </svg>
        <p className="muted">{data.counts.public_projects} of {data.counts.projects} projects are public</p>
      </section>
      <UsagePanel />
      <section className="ov-card ov-full"><h2>Recent activity</h2>
        {activity?.length ? activity.slice(0, 5).map((a) => <div className="ov-row" key={a.id}><span>{describeActivity(a.action)}</span><small>{fmtWhen(a.created_at)}</small></div>) : <p className="muted">No activity recorded yet.</p>}
      </section>
    </div>}
  </div>;
}
