"use client";
import { useStored } from "./useStored";
import { readLocks } from "@/lib/noteLock";
import { Icon, type IconName } from "./icons";
import Link from "next/link";
import { useEffect } from "react";
import { getApi, type Bookmark, type Project } from "@/lib/api";
import { apiFetch } from "@/lib/api/client";
import { domain, status, type Item } from "@/lib/reading";
import { excerpt, fmtWhen } from "@/lib/format";

type Note = { id: string; name: string; content: string; updated_at: string };

/** undefined while loading, null if it failed. */
function useLoad<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [value, setValue] = useStored<T | null | undefined>(`home:${key}`, undefined);
  useEffect(() => {
    const c = new AbortController();
    load(c.signal).then(setValue, () => { if (!c.signal.aborted) setValue((saved) => saved ?? null); });
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}

const newest = <T,>(list: T[], at: (x: T) => string, n = 3) => [...list].sort((a, b) => at(b).localeCompare(at(a))).slice(0, n);

function Card({ icon, title, href, list, empty, children }: { icon: IconName; title: string; href: string; list: unknown[] | null | undefined; empty: string; children: React.ReactNode }) {
  return <section className="ov-card ov-half">
    <div className="ov-head"><h2><Icon name={icon} />{title}</h2><Link href={href}>See all</Link></div>
    {list === undefined ? <p className="muted">Loading…</p> : list === null ? <p className="muted">{title} could not load. Reload to try again.</p> : list.length ? children : <p className="muted">{empty}</p>}
  </section>;
}

export function OverviewSections() {
  const reading = useLoad("reading", async (signal) => (await apiFetch<{ data: Item[] }>("/api/v1/reading/library", { signal })).data.filter((i) => !i.archived_at));
  const notes = useLoad<Note[]>("notes", async (s) => (await Promise.all((await getApi().getVaults(s)).map((v) => getApi().getNotes(v.id, s)))).flat()
    // Only what the card shows is kept.
    .map(({ id, name, content, updated_at }) => ({ id, name, content: content.slice(0, 400), updated_at })));
  const links = useLoad<Bookmark[]>("bookmarks", (s) => getApi().getBookmarks(s));
  const projects = useLoad<Project[]>("projects", (s) => getApi().getProjects(s));
  const open = (reading ?? []).filter((i) => status(i) !== "finished");

  return <>
    <Card icon="book" title="Reading" href="/reading" list={reading} empty="Save an article to start reading.">
      <div className="ov-stats">{(["unread", "reading", "finished"] as const).map((s) => <p key={s}><strong>{(reading ?? []).filter((i) => status(i) === s).length}</strong><small>{s}</small></p>)}</div>
      {newest(open, (i) => i.read_at ?? i.created_at).map((i) => <Link className="ov-item" key={i.id} href={`/read/${i.id}`}><span>{i.title}</span><small>{domain(i.url)}, {Math.round(i.progress ?? 0)}% read</small><progress max={100} value={i.progress ?? 0} /></Link>)}
    </Card>
    <Card icon="note" title="Notes" href="/notes" list={notes} empty="Press C to write your first note.">
      {newest(notes ?? [], (n) => n.updated_at).map((n) => <Link className="ov-item" key={n.id} href="/notes"><span>{n.name.replace(/\.md$/i, "")}</span><small className="ov-clip">{readLocks()[n.id] ? "Locked" : excerpt(n.content)}</small><small>{fmtWhen(n.updated_at)}</small></Link>)}
    </Card>
    <Card icon="bookmark" title="Bookmarks" href="/bookmarks" list={links} empty="No links saved yet.">
      {newest(links ?? [], (b) => b.created_at, 4).map((b) => <a className="ov-item" key={b.id} href={b.url} target="_blank" rel="noopener"><span>{b.title}</span><small>{domain(b.url)}</small></a>)}
    </Card>
    <Card icon="code" title="Projects" href="/projects" list={projects} empty="No projects yet.">
      {newest(projects ?? [], (p) => p.updated_at, 4).map((p) => <Link className="ov-item" key={p.id} href={`/projects?open=${encodeURIComponent(p.id)}`}><span>{p.title}</span><small>{p.visibility}, updated {fmtWhen(p.updated_at)}</small></Link>)}
    </Card>
  </>;
}
