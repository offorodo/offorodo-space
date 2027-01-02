"use client";
import { askText } from "./ask";
import { useStored } from "./useStored";
import { readCache } from "@/lib/cache";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Entry } from "./entries";
import { useCreate } from "./Shortcuts";
import { useAccess } from "./Access";
import { saveToReading } from "@/lib/saveToReading";
import { IconButton, More } from "./icons";
import { Empty, Skeleton } from "./ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { csrf } from "@/lib/api/real";
import { domain, download, status, tagsOf, urlKey, type Item, type Mark } from "@/lib/reading";
import { storageLevel, type Usage } from "@/lib/stats";
import "./reading.css";

const VIEWS = ["all", "unread", "reading", "finished", "liked", "archived", "highlights"] as const;
type Folder = { id: string; name: string };
const get = async <T,>(path: string) => (await apiFetch<{ data: T }>(`/api/v1/${path}`)).data;
const send = async (method: string, path: string, body?: object) => apiFetch(`/api/v1/${path}`, { method, body, headers: await csrf(), timeoutMs: 30_000 });

export function ReadingPanel() {
  const router = useRouter();
  const { guest } = useAccess();
  const [layout, setLayout] = useState<"tiles" | "rows">("tiles");
  const [selecting, setSelecting] = useState(false);
  const [organise, setOrganise] = useState(false);
  useEffect(() => { try { if (localStorage.getItem("view:reading") === "rows") setLayout("rows"); } catch { /* storage blocked */ } }, []);
  const choose = (next: "tiles" | "rows") => { setLayout(next); try { localStorage.setItem("view:reading", next); } catch { /* storage blocked */ } };
  const [items, setItems] = useStored<Item[]>("reading:items", []);
  const [marks, setMarks] = useStored<Mark[]>("reading:marks", []);
  const [folders, setFolders] = useStored<Folder[]>("reading:folders", []);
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
    if (!guest) get<Usage>("reading/usage").then((u) => { if (storageLevel(u.used, u.limit) !== "ok" || (u.database_used != null && storageLevel(u.database_used, u.database_limit) !== "ok")) setStorage("Storage is nearly full."); }, () => {});
    // "/" jumps to search, unless something is already being typed.
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || (e.target as Element).closest("input,textarea,select")) return;
      e.preventDefault(); search.current?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [guest]);

  const load = useCallback(async () => {
    try {
      const [a, b, c] = await Promise.all([get<Item[]>("reading/library"), get<Mark[]>("reading/marks"), get<Folder[]>("reading/folders")]);
      setItems(a); setMarks(b); setFolders(c); setMessage(""); setLoaded(true);
    } catch (e) { setMessage(readCache<Item[]>("reading:items")?.length ? "" : (e as Error).message); }
  }, [setItems, setMarks, setFolders]);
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
      const name = (await askText(kind === "tag" ? "Add which tag?" : "Remove which tag?", "", kind === "tag" ? "Add" : "Remove"))?.trim();
      if (name) await bulk((i) => send("PATCH", `reading/bookmarks/${i.id}`, { tags: kind === "tag" ? [...new Set([...tagsOf(i), name])] : tagsOf(i).filter((t) => t !== name) }));
    }
    if (kind === "trash") await bulk((i) => send("DELETE", `reading/bookmarks/${i.id}`));
  }
  async function editFolder(how: "new" | "rename" | "delete") {
    const current = folders.find((f) => f.id === folder);
    try {
      if (how === "delete") {
        await send("DELETE", `reading/folders/${folder}`); setFolder("");
      } else {
        const name = (await askText("Folder name", how === "rename" ? current!.name : ""))?.trim();
        if (!name) return;
        await send(how === "new" ? "POST" : "PATCH", how === "new" ? "reading/folders" : `reading/folders/${folder}`, { name });
      }
      await load();
    } catch (e) { setMessage((e as Error).message); }
  }

  async function add() {
    const url = (await askText("Paste the link of the article", "", "Save"))?.trim();
    if (!url) return;
    setMessage("Fetching the article…");
    try { router.push(`/read/${await saveToReading(url)}`); } catch (e) { setMessage((e as Error).message); }
  }
  useCreate("reading", () => void add());
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; });
  const change = async (work: () => Promise<unknown>) => { try { await work(); await load(); } catch (e) { setMessage((e as Error).message); } };
  const flag = (i: Item, key: "liked" | "archived") => change(() => send("PATCH", `reading/bookmarks/${i.id}`, { [key]: !(key === "liked" ? i.liked_at : i.archived_at) }));
  const filtered = [folder, tag, dupes].filter(Boolean).length;
  const empty = !items.length ? { title: "Your library is empty", hint: "Use Save to Reading in the extension, or the + button above." }
    : q || filtered ? { title: "Nothing matches", hint: "Try another search or clear the filters." }
    : view === "highlights" ? { title: "No highlights yet", hint: "Select text in an article to highlight it." }
    : { title: "Nothing here", hint: "Articles show up here as you read and sort them." };

  return <section className="shelf">
    <div className="head"><h1>Reading</h1><span className="head-actions">
      <button type="button" className="add" aria-label="Save a link" title="Save a link (Space)" onClick={() => void add()}>+</button>
      <More>
        {!guest && <Link href="/reading/stats">Activity</Link>}
        <button type="button" onClick={() => choose(layout === "tiles" ? "rows" : "tiles")}>{layout === "tiles" ? "Compact list" : "Comfortable list"}</button>
        {!guest && view !== "highlights" && list.length > 0 && !selecting && <button type="button" onClick={() => setSelecting(true)}>Select</button>}
        {!guest && <button type="button" onClick={() => void editFolder("new")}>New folder</button>}
        {!guest && folder && <><button type="button" onClick={() => void editFolder("rename")}>Rename folder</button><button type="button" onClick={() => void editFolder("delete")}>Delete folder</button></>}
        {(["md", "csv", "json"] as const).map((f) => <button type="button" key={f} disabled={!exporting.length} onClick={() => download(f, exporting, marks)}>Export {f.toUpperCase()}</button>)}
      </More>
    </span></div>
    {storage && <p role="alert" className="notice">{storage} <Link href="/reading/stats">See details</Link></p>}
    <nav className="views" aria-label="Show">{VIEWS.map((v) => <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}</nav>
    <div className="toolbar">
      <input ref={search} className="input find" type="search" placeholder="Search your library" aria-label="Search" aria-keyshortcuts="/" value={query} onChange={(e) => setQuery(e.target.value)} />
      <IconButton className="tool-icon" icon="filter" label={filtered ? `Sort and filter (${filtered} on)` : "Sort and filter"} aria-expanded={organise} aria-controls="organise" data-on={filtered > 0} onClick={() => setOrganise(!organise)} />
    </div>
    {organise && <div className="toolbar organise" id="organise">
      <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="saved">Newest</option><option value="oldest">Oldest</option><option value="read">Last read</option><option value="title">Title</option></select>
      <select aria-label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)}><option value="">All folders</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <select aria-label="Tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>
      <button type="button" className="btn" aria-pressed={dupes} onClick={() => setDupes(!dupes)}>Duplicates</button>
    </div>}
    {selecting && view !== "highlights" && <div className="toolbar">
      <button type="button" className="btn" onClick={() => { setSelecting(false); setPicked(new Set()); }}>Done</button>
      <button type="button" className="btn" onClick={() => setPicked(new Set(chosen.length === list.length ? [] : list.map((i) => i.id)))}>{chosen.length === list.length ? "Clear all" : "Select all"}</button>
      {chosen.length > 0 && <select aria-label="Actions" value="" onChange={(e) => void act(e.target.value)}>
        <option value="">{chosen.length} selected…</option><option value="flag:liked">Like or unlike</option><option value="flag:archived">Archive or unarchive</option><option value="finish:">Mark finished</option>
        <option value="tag:">Add tag</option><option value="untag:">Remove tag</option><option value="move:">Remove from folder</option>
        {folders.map((f) => <option key={f.id} value={`move:${f.id}`}>Move to {f.name}</option>)}<option value="trash:">Move to trash</option>
      </select>}
    </div>}
    {message && !(items.length && message === "Loading your library…") && <p role="status" className="muted">{message}{!loaded && message !== "Loading your library…" && <> <button type="button" className="btn" onClick={() => { setMessage("Loading your library…"); void load(); }}>Try again</button></>}</p>}
    {!loaded && !items.length && message === "Loading your library…" && <Skeleton lines={5} />}
    {view === "highlights"
      ? <div className="quotes">{quotes.slice(0, shown).map((m) => <Link key={m.id} href={`/read/${m.bookmark_id}?h=${m.id}`} className={`quote ${m.color}`}>
          <blockquote>{m.quote}</blockquote>
          {m.note && <span>{m.note}</span>}<small className="muted">{m.title}</small>
        </Link>)}</div>
      : <ul className={`entries sheet reading-list as-${layout}`}>{list.slice(0, shown).map((i) => {
          const state = i.article_status === "failed" ? "Fetch failed" : status(i) === "reading" ? `${Math.round(i.progress! * 100)}% read` : status(i) === "finished" ? "Finished" : "Unread";
          return <Entry key={i.id} title={i.title} selected={picked.has(i.id)} pressed={selecting ? picked.has(i.id) : undefined}
            onOpen={() => selecting ? toggle(i.id) : router.push(`/read/${i.id}`)}
            kicker={domain(i.url).replace(/^www\./, "")}
            summary={i.description || i.excerpt}
            meta={<>
              {[i.author, i.word_count ? `${Math.max(1, Math.round(i.word_count / 230))} min` : "", state, i.liked_at ? "Liked" : "", i.archived_at ? "Archived" : "", counts.get(urlKey(i.url))! > 1 ? "Duplicate" : ""].filter(Boolean).join(" · ")}
              {status(i) === "reading" && <span className="track" aria-hidden="true"><i style={{ width: `${(i.progress ?? 0) * 100}%` }} /></span>}
            </>}
            aside={i.cover_url?.startsWith("https:") ? <img className="cover" src={i.cover_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : null}>
            {!guest && <button type="button" onClick={() => void flag(i, "liked")}>{i.liked_at ? "Unlike" : "Like"}</button>}
            {!guest && <button type="button" onClick={() => void flag(i, "archived")}>{i.archived_at ? "Unarchive" : "Archive"}</button>}
            {!guest && <button type="button" onClick={() => void change(() => send("PATCH", `reading/bookmarks/${i.id}/progress`, { progress: 1 }))}>Mark finished</button>}
            <button type="button" onClick={() => window.open(/^https?:/.test(i.url) ? i.url : "about:blank", "_blank", "noopener")}>Original page</button>
            {!guest && i.article_status !== "ready" && <button type="button" onClick={() => { setMessage("Fetching the article…"); void send("POST", `reading/bookmarks/${i.id}/extract`, {}).then(() => setMessage(""), (e: Error) => setMessage(e.message)).then(load); }}>Retry fetching</button>}
            {!guest && <button type="button" className="danger" onClick={() => { void change(() => send("DELETE", `reading/bookmarks/${i.id}`)); }}>Delete</button>}
          </Entry>; })}</ul>}
    {loaded && !(view === "highlights" ? quotes : list).length && <Empty {...empty} />}
    {(view === "highlights" ? quotes : list).length > shown && <button type="button" className="btn" onClick={() => setShown(shown + 40)}>Show more</button>}
  </section>;
}
