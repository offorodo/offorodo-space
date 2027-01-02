"use client";
import { askConfirm } from "../ask";
import { readLocks } from "@/lib/noteLock";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getApi, type HomepageConfig } from "@/lib/api";
import { addNote, removeNote, noteSectionId, MAX_SECTIONS } from "@/lib/homeNotes";
import { category, placeOf, type LibraryFile } from "@/lib/library";
import { editHomepage, listedChange, type ListKind } from "@/lib/publish";
import { DEFAULT_SECTIONS } from "@/lib/sections";
import { CopyButton, Search, matches } from "../library";
import { Button, Notice, Skeleton } from "../ui";
import { toast } from "../toast";

const GROUPS = ["All", "Notes", "Links", "Reading", "Projects", "Collections", "Photos", "Audio", "Videos", "Files"] as const;
type Group = (typeof GROUPS)[number];
type Item = { key: string; group: Exclude<Group, "All">; title: string; state: string; live: boolean; link: string } &
  ({ kind: ListKind; id: string } | { kind: "reading"; id: string } | { kind: "note"; note: { id: string; name: string; content: string } } | { kind: "file"; file: LibraryFile });
type Data = { items: Item[]; config: HomepageConfig };

const csrf = async () => (await getApi().getSession()).csrf_token;

async function load(): Promise<Data> {
  const api = getApi();
  const [config, projects, bookmarks, collections, vaults, res] = await Promise.all([
    api.getHomepageConfig(), api.getProjects(), api.getBookmarks(), api.getCollections(), api.getVaults(), fetch("/api/v1/library", { cache: "no-store" }),
  ]);
  const notes = (await Promise.all(vaults.map((v) => api.getNotes(v.id)))).flat();
  const files: LibraryFile[] = res.ok ? (await res.json()).data : [];
  const saved = await fetch("/api/v1/reading/library", { cache: "no-store" });
  // An API that has not been updated sends no visibility, so Reading is left out until it is.
  const reading: { id: string; title: string; url: string; visibility?: string }[] = saved.ok ? (await saved.json()).data : [];
  const listed = ([["project", "Projects", projects], ["bookmark", "Links", bookmarks], ["collection", "Collections", collections]] as const)
    .flatMap(([kind, group, list]) => list.map((x): Item => ({ key: x.id, kind, id: x.id, group, title: x.title, live: x.visibility === "public", state: x.visibility,
      link: "url" in x && x.url ? x.url : `/shared#${x.id}` })));
  return { config, items: [
    // A locked note cannot be published, so it is not offered here.
    ...notes.filter((note) => !readLocks()[note.id]).map((note): Item => {
      const live = config.sections?.some((s) => s.id === noteSectionId(note.id) && !s.hidden) ?? false;
      return { key: note.id, kind: "note", note, group: "Notes", title: note.name.replace(/\.md$/i, ""), live, state: live ? "public" : "private", link: `/writing#${noteSectionId(note.id)}` };
    }),
    ...listed,
    ...reading.filter((r) => r.visibility).map((r): Item => ({ key: r.id, kind: "reading", id: r.id, group: "Reading", title: r.title, live: r.visibility === "public", state: r.visibility!, link: r.url })),
    ...files.filter((f) => !f.deleted_at).map((file): Item => {
      const kind = category(file.mime);
      const group = kind === "Photos" || kind === "Audio" || kind === "Videos" ? kind : "Files";
      const later = !!file.show_from && Date.parse(file.show_from) > Date.now();
      return { key: file.id, kind: "file", file, group, title: file.name, live: !!file.published, state: !file.published ? "private" : later ? "scheduled" : "public", link: `/blob/files/${file.id}` };
    }),
  ] };
}

async function setPublic(item: Item, on: boolean, data: Data): Promise<HomepageConfig> {
  const api = getApi();
  if (item.kind === "note") {
    return editHomepage(api, (c) => {
      const sections = on ? addNote(c.sections ?? DEFAULT_SECTIONS, item.note) : removeNote(c.sections ?? DEFAULT_SECTIONS, item.note.id);
      if (sections.length > MAX_SECTIONS) throw new Error(`Your homepage holds ${MAX_SECTIONS} posts and notes.`);
      return { sections, ...(on ? { hidden_blocks: (c.hidden_blocks ?? []).filter((x) => x !== "notes") } : {}) };
    });
  }
  if (item.kind === "file") {
    const res = await fetch(`/api/v1/library/${item.file.id}`, { method: "PATCH", headers: { "X-CSRF-Token": await csrf() }, body: JSON.stringify(on ? { published: true, show_from: null } : { published: false }) });
    if (!res.ok) throw new Error();
    return on ? editHomepage(api, (c) => ({ hidden_blocks: (c.hidden_blocks ?? []).filter((x) => x !== placeOf(item.file)) })) : data.config;
  }
  if (item.kind === "reading") {
    const res = await fetch(`/api/v1/reading/bookmarks/${item.id}`, { method: "PATCH", headers: { "X-CSRF-Token": await csrf(), "Content-Type": "application/json" }, body: JSON.stringify({ visibility: on ? "public" : "private" }) });
    if (!res.ok) throw new Error();
    return data.config;
  }
  const change = { visibility: on ? "public" as const : "private" as const };
  if (item.kind === "project") await api.updateProject(item.id, change);
  else if (item.kind === "bookmark") await api.updateBookmark(item.id, change);
  else await api.updateCollection(item.id, change);
  const publicIds = data.items.flatMap((i) => i.kind === item.kind && i.live ? [i.key] : []);
  return editHomepage(api, (c) => listedChange(c, item.kind as ListKind, item.key, on, publicIds));
}

export function Visibility() {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [group, setGroup] = useState<Group>("All");
  const [query, setQuery] = useState("");

  useEffect(() => { load().then(setData).catch(() => setError("Could not load your library. Refresh to try again.")); }, []);

  async function change(chosen: Item[], on: boolean) {
    if (!data) return;
    setBusy(true); setError("");
    let current = data, done = 0;
    for (const item of chosen) {
      try {
        const config = await setPublic(item, on, current);
        current = { config, items: current.items.map((i) => i.key === item.key ? { ...i, live: on, state: on ? "public" : "private" } : i) };
        setData(current); done++;
      } catch (e) { setError(`Could not change “${item.title}”. ${e instanceof Error ? e.message : ""}`); }
    }
    if (done) toast(done === 1 ? (on ? "Now public" : "Now private") : `${done} items are now private`);
    setBusy(false);
  }
  async function toggle(item: Item) {
    if (!item.live && !(await askConfirm(`Make “${item.title}” public?`, { message: `Anyone can see it.${item.kind === "note" ? " Notes show the first 2000 characters as plain text." : ""}`, ok: "Make public" }))) return;
    void change([item], !item.live);
  }

  if (!data) return error ? <Notice>{error}</Notice> : <Skeleton lines={5} />;
  const shown = data.items.filter((i) => (group === "All" || i.group === group) && matches(query, i.title));
  const open = data.items.filter((i) => i.state !== "private");
  const own = data.config.links ?? [];

  return <>
    {error && <Notice>{error}</Notice>}
    <div className="bar">
      <p className="muted">{open.length} of {data.items.length} items are not private. See them on <a href="/shared" target="_blank" rel="noreferrer">your shared page</a>.</p>
      <Button disabled={busy || !open.length} onClick={() => void askConfirm(`Make all ${open.length} items private?`, { ok: "Make private" }).then((yes) => { if (yes) void change(open, false); })}>Make all private</Button>
    </div>
    <div className="segments tabs" role="group" aria-label="Kind">{GROUPS.map((g) => <button type="button" key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>{g}</button>)}</div>
    <div className="toolbar"><Search value={query} onChange={setQuery} /></div>
    <ul className="list">{shown.map((i) => <li className="item" key={i.key}>
      <span className="grow"><strong>{i.title}</strong><small className="muted">{i.group} · {i.state}</small></span>
      {i.live && <CopyButton text={new URL(i.link, window.location.origin).href} label="Copy link" icon="link" />}
      <Button disabled={busy} primary={!i.live} onClick={() => toggle(i)}>{i.live ? "Make private" : "Make public"}</Button>
      {i.state === "unlisted" && <Button disabled={busy} onClick={() => void change([i], false)}>Make private</Button>}
    </li>)}</ul>
    {!shown.length && <p className="muted">{data.items.length ? "Nothing in this view." : "Nothing to publish yet. Add notes, links, projects or files first."}</p>}
    {own.length > 0 && (group === "All" || group === "Links") && <p className="muted after">{own.length} homepage link{own.length === 1 ? " is" : "s are"} also public. Edit them in <Link href="/admin?tab=homepage">Homepage</Link>.</p>}
  </>;
}
