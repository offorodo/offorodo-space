"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, getApi, type ActiveSession, type ApiStatus, type Overview } from "@/lib/api";
import { fmtBytes } from "@/lib/format";
import { BackupTools } from "./admin/BackupTools";
import { HomepagePanel } from "./HomepagePanel";
import { LinkCheck } from "./admin/LinkCheck";
import { Visibility } from "./admin/Visibility";
import { Button, Notice, Skeleton } from "./ui";

const TABS = [["status", "Status"], ["homepage", "Homepage"], ["visibility", "Visibility"], ["links", "Link check"], ["backup", "Backup"]] as const;
type Tab = (typeof TABS)[number][0];

export function AdminPanel() {
  const router = useRouter();
  const asked = useSearchParams().get("tab");
  const tab: Tab = TABS.find(([value]) => value === asked)?.[0] ?? "status";
  const setTab = (next: Tab) => router.replace(`/admin?tab=${next}`, { scroll: false });
  // Once opened, the editor stays mounted so switching tabs keeps unsaved edits.
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (tab === "homepage") setEditing(true); }, [tab]);
  return <section>
    <h1>Admin</h1>
    <p className="muted">Edit your homepage, control what visitors see and look after your library.</p>
    <div className="segments tabs" role="group" aria-label="Admin area">{TABS.map(([value, label]) => <button type="button" key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>{label}</button>)}</div>
    {tab === "status" && <Status />}
    {(editing || tab === "homepage") && <div hidden={tab !== "homepage"}><HomepagePanel /></div>}
    {tab === "visibility" && <Visibility />}
    {tab === "links" && <LinkCheck />}
    {tab === "backup" && <BackupTools />}
  </section>;
}

function Status() {
  const [data, setData] = useState<{ status: ApiStatus; ms: number; overview: Overview; sessions: ActiveSession[] } | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setData(null); setError("");
    const start = performance.now();
    const timed = getApi().getStatus().then((status) => ({ status, ms: Math.round(performance.now() - start) }));
    Promise.all([timed, getApi().getOverview(), getApi().getSessions()])
      .then(([s, overview, sessions]) => { if (live) setData({ ...s, overview, sessions }); })
      .catch((e) => { if (live) setError(`Could not check your space. ${e instanceof ApiError ? e.message : "Try again."}`); });
    return () => { live = false; };
  }, [tick]);

  if (error) return <><Notice>{error}</Notice><Button onClick={() => setTick(tick + 1)}>Try again</Button></>;
  if (!data) return <Skeleton lines={4} />;
  const { overview: { counts, failed_logins_7d: failedLogins }, status, ms, sessions } = data;
  const cards = [
    ["API", status.api, `answered in ${ms} ms`],
    ["Database", status.database, status.database === "connected" ? "Reads are working" : "Check the Worker's D1 binding"],
    ["Public projects", String(counts.public_projects), `of ${counts.projects} projects`],
    ["Notes", String(counts.notes), `${fmtBytes(counts.note_bytes)} stored`],
    ["Signed-in sessions", String(sessions.length), "including this one"],
    ["Failed sign-ins", String(failedLogins), "in the last 7 days"],
  ];
  return <>
    <div className="stats">{cards.map(([label, value, note]) => <div className="stat flat" key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></div>)}</div>
    <div className="quick after">
      <Button onClick={() => setTick(tick + 1)}>Check again</Button>
      <Link className="btn" href="/settings">Passwords and sessions</Link>
      <Link className="btn" href="/infrastructure">Provider usage</Link>
    </div>
  </>;
}
