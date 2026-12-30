"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { csrf } from "@/lib/api/real";
import { domain, download, status, tagsOf, urlKey, type Item, type Mark } from "@/lib/reading";
import { storageLevel, type Usage } from "@/lib/stats";
import "./reading.css";

const VIEWS = ["all", "unread", "reading", "finished", "liked", "archived", "highlights"] as const;
type Folder = { id: string; name: string };
const get = async <T,>(path: string) => (await apiFetch<{ data: T }>(`/api/v1/${path}`)).data;
const send = async (method: string, path: string, body?: object) => apiFetch(`/api/v1/${path}`, { method, body, headers: await csrf() });

export function ReadingPanel() {
  const [items, setItems] = useState<Item[]>([]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [view, setView] = useState<(typeof VIEWS)[number]>("all");
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState("saved");
  const [dupes, setDupes] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(40);
  const [message, setMessage] = useState("Loading your library…");
  const [loaded, setLoaded] = useState(false);
  const [storage, setStorage] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    get<Usage>("reading/usage").then((u) => { if (storageLevel(u.used, u.limit) !== "ok" || (u.database_used != null && storageLevel(u.database_used, u.database_limit) !== "ok")) setStorage("Storage is nearly full."); }, () => {});
    // "/" jumps to search, unless something is already being typed.
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || (e.target as Element).closest("input,textarea,select")) return;
      e.preventDefault(); search.current?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const load = useCallback(async () => {
    try {
      const [a, b, c] = await Promise.all([get<Item[]>("reading/library"), get<Mark[]>("reading/marks"), get<Folder[]>("reading/folders")]);
      setItems(a); setMarks(b); setFolders(c); setMessage(""); setLoaded(true);
    } catch (e) { setMessage((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => setShown(40), [view, query, folder, tag, sort, dupes]);

  const tags = useMemo(() => [...new Set(items.flatMap(tagsOf))].sort(), [items]);
  const counts = useMemo(() => items.reduce((m, i) => m.set(urlKey(i.url), (m.get(urlKey(i.url)) ?? 0) + 1), new Map<string, number>()), [items]);
  const q = query.trim().toLowerCase();
  const has = (...v: (string | null)[]) => v.join(" ").toLowerCase().includes(q);

  const list = items.filter((i) =>
    (view === "all" || view === "highlights" || (view === "archived" ? !!i.archived_at : !i.archived_at && (view === "liked" ? !!i.liked_at : status(i) === view)))
    && (!folder || i.folder_id === folder) && (!tag || tagsOf(i).includes(tag)) && (!dupes || counts.get(urlKey(i.url))! > 1)
    && (view === "highlights" || has(i.title, i.url, i.author, i.description, i.excerpt, tagsOf(i).join(" "))),
  ).sort((a, b) => dupes ? urlKey(a.url).localeCompare(urlKey(b.url)) : sort === "title" ? a.title.localeCompare(b.title)
    : sort === "read" ? (b.read_at ?? "").localeCompare(a.read_at ?? "") : sort === "oldest" ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at));
  const ids = new Set(list.map((i) => i.id));
  const quotes = marks.filter((m) => ids.has(m.bookmark_id) && has(m.quote, m.note, m.title));
  // Actions only ever touch what is both ticked and visible.
  const chosen = list.filter((i) => picked.has(i.id));
  const exporting = chosen.length ? chosen : view === "highlights" ? list.filter((i) => quotes.some((m) => m.bookmark_id === i.id)) : list;

  async function bulk(work: (i: Item) => Promise<unknown>) {
    setMessage("Saving…");
    let failed = 0;
    for (const i of chosen) await work(i).catch(() => failed++);
    await load();
    setPicked(new Set());
    if (failed) setMessage(`${failed} could not be changed.`);
  }
  async function act(value: string) {
    const [kind, arg] = [value.slice(0, value.indexOf(":")), value.slice(value.indexOf(":") + 1)];
    if (kind === "flag") await bulk((i) => send("PATCH", `reading/bookmarks/${i.id}`, { [arg]: !(arg === "liked" ? i.liked_at : i.archived_at) }));
    if (kind === "finish") await bulk((i) => send("PATCH", `reading/bookmarks/${i.id}/progress`, { progress: 1 }));
    if (kind === "move") await bulk((i) => send("PATCH", `reading/bookmarks/${i.id}`, { folder_id: arg || null }));
    if (kind === "tag" || kind === "untag") {
      const name = window.prompt(kind === "tag" ? "Add which tag?" : "Remove which tag?")?.trim();
      if (name) await bulk((i) => send("PATCH", `bookmarks/${i.id}`, { tags: kind === "tag" ? [...new Set([...tagsOf(i), name])] : tagsOf(i).filter((t) => t !== name) }));
    }
    if (kind === "trash" && window.confirm(`Move ${chosen.length} to the trash?`)) await bulk((i) => send("DELETE", `bookmarks/${i.id}`));
  }
  async function editFolder(how: "new" | "rename" | "delete") {
    const current = folders.find((f) => f.id === folder);
    try {
      if (how === "delete") {
        if (!window.confirm(`Delete the folder “${current!.name}”? Bookmarks are kept.`)) return;
        await send("DELETE", `reading/folders/${folder}`); setFolder("");
      } else {
        const name = window.prompt("Folder name", how === "rename" ? current!.name : "")?.trim();
        if (!name) return;
        await send(how === "new" ? "POST" : "PATCH", how === "new" ? "reading/folders" : `reading/folders/${folder}`, { name });
      }
      await load();
    } catch (e) { setMessage((e as Error).message); }
  }

  return <section className="shelf">
    <h1>Reading</h1>
    <p><Link href="/reading/stats">Activity and storage</Link></p>
    {storage && <p role="alert" className="warn">{storage} <Link href="/reading/stats">See details</Link></p>}
    <nav>{VIEWS.map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}</nav>
    <div className="bar">
      <input ref={search} className="input" type="search" placeholder="Search ( / )" aria-label="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
      <select aria-label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)}><option value="">All folders</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <button onClick={() => void editFolder("new")}>New folder</button>
      {folder && <><button onClick={() => void editFolder("rename")}>Rename</button><button onClick={() => void editFolder("delete")}>Delete folder</button></>}
      <select aria-label="Tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>
      <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="saved">Newest</option><option value="oldest">Oldest</option><option value="read">Last read</option><option value="title">Title</option></select>
      <label><input type="checkbox" checked={dupes} onChange={(e) => setDupes(e.target.checked)} /> Duplicates</label>
    </div>
    <div className="bar">
      {view !== "highlights" && <label><input type="checkbox" checked={list.length > 0 && chosen.length === list.length} onChange={(e) => setPicked(new Set(e.target.checked ? list.map((i) => i.id) : []))} /> Select all</label>}
      {chosen.length > 0 && <select aria-label="Actions" value="" onChange={(e) => void act(e.target.value)}>
        <option value="">{chosen.length} selected…</option><option value="flag:liked">Like or unlike</option><option value="flag:archived">Archive or unarchive</option><option value="finish:">Mark finished</option>
        <option value="tag:">Add tag</option><option value="untag:">Remove tag</option><option value="move:">Remove from folder</option>
        {folders.map((f) => <option key={f.id} value={`move:${f.id}`}>Move to {f.name}</option>)}<option value="trash:">Move to trash</option>
      </select>}
      <span>Export</span>{(["md", "csv", "json"] as const).map((f) => <button key={f} disabled={!exporting.length} onClick={() => download(f, exporting, marks)}>{f}</button>)}
    </div>
    {message && <p role="status">{message}{!loaded && message !== "Loading your library…" && <> <button onClick={() => { setMessage("Loading your library…"); void load(); }}>Try again</button></>}</p>}
    {view === "highlights"
      ? quotes.slice(0, shown).map((m) => <article key={m.id} className={`quote ${m.color}`}>
          <blockquote><Link href={`/read/${m.bookmark_id}?h=${m.id}`}>{m.quote}</Link></blockquote>
          {m.note && <p>{m.note}</p>}<small>{m.title}</small>
        </article>)
      : list.slice(0, shown).map((i) => <article key={i.id} className="row">
          <input type="checkbox" aria-label={`Select ${i.title}`} checked={picked.has(i.id)} onChange={() => setPicked((p) => { const n = new Set(p); if (!n.delete(i.id)) n.add(i.id); return n; })} />
          <div>
            <h2><Link href={`/read/${i.id}`}>{i.title}</Link></h2>
            {(i.description || i.excerpt) && <p>{i.description || i.excerpt}</p>}
            <small>
              <a href={/^https?:/.test(i.url) ? i.url : undefined} target="_blank" rel="noreferrer">{domain(i.url)}</a>
              {i.author && <span>{i.author}</span>}
              <span>Saved {new Date(i.created_at).toLocaleDateString()}</span>
              <span>{status(i) === "reading" ? `${Math.round(i.progress! * 100)}% read` : status(i)}</span>
              {i.read_at && <span>Last read {new Date(i.read_at).toLocaleDateString()}</span>}
              {tagsOf(i).map((t) => <button key={t} onClick={() => setTag(t)}>#{t}</button>)}
              {counts.get(urlKey(i.url))! > 1 && <span>Duplicate</span>}
            </small>
          </div>
          {i.cover_url?.startsWith("https:") && <img src={i.cover_url} alt="" loading="lazy" referrerPolicy="no-referrer" />}
        </article>)}
    {loaded && !(view === "highlights" ? quotes : list).length && <p>{!items.length ? "Your library is empty. Save a page with the extension or from Bookmarks."
      : q || folder || tag || dupes ? "Nothing matches these filters." : view === "highlights" ? "Select text in an article to highlight it." : "Nothing here yet."}</p>}
    {(view === "highlights" ? quotes : list).length > shown && <button onClick={() => setShown(shown + 40)}>Show more</button>}
  </section>;
}
