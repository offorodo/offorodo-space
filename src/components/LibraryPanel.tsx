"use client";
import { useStored } from "./useStored";
import { LockedPreview } from "./LockedPreview";
import { readLocks } from "@/lib/noteLock";
import { uploadPresigned } from "@vercel/blob/client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Head, Modal, Search, ErrorNote, CopyButton } from "./library";
import { useCreate } from "./Shortcuts";
import { useAccess } from "./Access";
import { Button, Empty, Field, Skeleton } from "./ui";
import { IconButton, LayoutToggle, More } from "./icons";
import { toast } from "./toast";
import { excerpt } from "@/lib/format";
import { getApi } from "@/lib/api";
import { category, isPicture, placeOf, warning, type LibraryFile } from "@/lib/library";

const size = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
const isNote = (name: string) => /\.(txt|md)$/i.test(name);
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const scheduled = (f: LibraryFile) => !!f.show_from && Date.parse(f.show_from) > Date.now();
/** A date in the form a datetime-local input expects. */
const local = (iso: string) => new Date(Date.parse(iso) - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const whereIs = (f: LibraryFile) => !f.published ? "Private" : !("section" in f) ? "On homepage" : scheduled(f) ? `Shows ${when(f.show_from!)}` : `In ${placeOf(f) === "photos" ? "Photos" : "Files"}`;
const TABS = ["All", "Photos", "Documents", "Notes", "Audio", "Videos", "Other"];
async function addNote(name: string, content: string) {
  const api = getApi();
  const vault = (await api.getVaults())[0] ?? await api.createVault("Notes");
  await api.createNote(vault.id, name.replace(/\.(txt|md)$/i, ""), content);
}
const csrf = async () => (await (await fetch("/api/v1/auth/session", { cache: "no-store" })).json()).data.csrf_token as string;

export function LibraryPanel() {
  const { guest, can } = useAccess();
  const [files, setFiles] = useStored<LibraryFile[]>("files", []);
  const [usage, setUsage] = useState<{ used: number; limit: number | null } | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("tiles");
  const [editing, setEditing] = useState<{ id: string; name: string; description: string } | null>(null);
  const [query, setQuery] = useState("");
  const [trash, setTrash] = useState(false);
  const [tab, setTab] = useState("All");
  const [open, setOpen] = useState<LibraryFile | null>(null);
  const [sort, setSort] = useState("new");
  const [favorites, setFavorites] = useState(false);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [notes, setNotes] = useState<{ id: string; name: string; content: string; lock_hash?: string | null }[] | null>(null);
  const [placing, setPlacing] = useState<{ file: LibraryFile; section: string; from: string } | null>(null);
  const [off, setOff] = useState<string[]>([]);
  useEffect(() => { if (!guest) getApi().getHomepageConfig().then((c) => setOff(c.hidden_blocks ?? [])).catch(() => {}); }, [guest]);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (tab !== "Notes") return;
    void (async () => { const api = getApi(); setNotes((await Promise.all((await api.getVaults()).map((v) => api.getNotes(v.id)))).flat()); })()
      .catch(() => { setNotes([]); setError("Could not load notes."); });
  }, [tab]);

  const load = useCallback(async (withUsage = true) => {
    const res = await fetch("/api/v1/library", { cache: "no-store" });
    if (!res.ok) { setLoading(false); return setError("Could not load the Library. Sign in and try again."); }
    setFiles((await res.json()).data);
    setLoading(false);
    if (!withUsage || guest) return;
    const u = await fetch("/blob/upload", { cache: "no-store" });
    setUsage(u.ok ? await u.json() : null);
  }, [guest, setFiles]);
  useEffect(() => { load().catch(() => { setLoading(false); setError("Could not load the Library. Check your connection."); }); }, [load]);
  useEffect(() => { try { setView(localStorage.getItem("view:LibraryPanel") ?? "tiles"); } catch { /* storage blocked */ } }, []);
  const choose = (next: string) => { setView(next); try { localStorage.setItem("view:LibraryPanel", next); } catch { /* storage blocked */ } };

  const send = async (url: string, method: string, body?: object, reload = true) => {
    const res = await fetch(url, { method, headers: { "X-CSRF-Token": await csrf() }, body: body && JSON.stringify(body) });
    setStatus("");
    setError(res.ok ? "" : "That change failed.");
    // Only uploads and permanent deletes change how much is stored.
    if (reload) await load(method === "POST" || url.startsWith("/blob/"));
    return res.ok;
  };
  const add = async (list: FileList) => {
    for (const f of Array.from(list)) {
      if (isNote(f.name) && can("notes")) {
        try { await addNote(f.name, await f.text()); setStatus(`${f.name} was added to Notes.`); }
        catch { setError(`${f.name} could not be saved as a note.`); }
        continue;
      }
      try {
        const token = await csrf();
        const mime = f.type || (f.name.endsWith(".md") ? "text/markdown" : "application/octet-stream");
        // Books, archives and big files go to Koofr. Above 100 MB the Worker's free plan refuses the request, so those stay on Blob.
        if (!guest && f.size <= 100e6 && (f.size > 20e6 || /\.(pdf|epub|m4b|zip|7z|rar|tar|gz)$/i.test(f.name))) {
          setStatus(`Uploading ${f.name}…`);
          const res = await fetch(`/api/v1/library/koofr?${new URLSearchParams({ name: f.name, mime })}`, { method: "POST", headers: { "X-CSRF-Token": token, "Content-Type": mime }, body: f });
          if (res.ok) { setStatus(""); setError(""); await load(); continue; }
          // 503: Koofr is not set up yet, so carry on with Blob.
          if (res.status !== 503) {
            setStatus("");
            setError(`${f.name} was not uploaded. Koofr upload failed (error ${res.status}).`);
            return;
          }
        }
        // The Blob SDK retries rejected uploads from 0%, so stop as soon as progress falls back.
        const stop = new AbortController();
        let best = 0;
        const blob = await uploadPresigned(`library/${crypto.randomUUID()}/file${/\.[a-z0-9]{1,8}$/i.exec(f.name)?.[0].toLowerCase() ?? ""}`, f, {
          access: "private", handleUploadUrl: "/blob/upload", clientPayload: token, contentType: mime, multipart: f.size > 5e6, abortSignal: stop.signal,
          onUploadProgress: (p) => { if (p.percentage < best - 20) stop.abort(); best = Math.max(best, p.percentage); setStatus(`${f.name}: ${Math.round(p.percentage)}%`); },
        });
        await send("/api/v1/library", "POST", { pathname: blob.pathname, name: f.name, mime, size: f.size });
      } catch { setStatus(""); setError(`${f.name} was not uploaded. Check that a private Blob store is connected, then redeploy.`); return; }
    }
  };

  const shown = files.filter((f) => !!f.deleted_at === trash && `${f.name} ${f.description}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.favorite - a.favorite);
  const level = usage?.limit ? warning(usage.used, usage.limit) : null;

  const move = async (f: LibraryFile) => {
    try {
      const res = await fetch(`/blob/files/${f.id}`);
      if (!res.ok) throw new Error();
      // Downloaded as bytes for .txt and .md alike, so read it as text here.
      await addNote(f.name, await res.text());
      await send(`/api/v1/library/${f.id}`, "DELETE");
    } catch { setError(`${f.name} could not be moved to Notes.`); }
  };
  const visible = shown.filter((f) => (tab === "All" || category(f.mime) === tab) && (!favorites || f.favorite));
  if (sort === "name") visible.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "size") visible.sort((a, b) => b.size - a.size);
  const live = files.filter((f) => !f.deleted_at);
  const remove = async (f: LibraryFile) => {
    if (await send(`/api/v1/library/${f.id}`, "DELETE")) toast("Moved to trash", async () => { await send(`/api/v1/library/${f.id}`, "PATCH", { restore: true }); });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const { id, name, description } = editing;
    if (await send(`/api/v1/library/${id}`, "PATCH", { name: name.trim(), description })) { setEditing(null); toast("Saved"); }
  };
  const place = (f: LibraryFile) => setPlacing({ file: f, section: f.section ?? "auto", from: scheduled(f) ? local(f.show_from!) : "" });
  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placing) return;
    const { file, section, from } = placing;
    if (await send(`/api/v1/library/${file.id}`, "PATCH", { published: true, section, show_from: from ? new Date(from).toISOString() : null })) {
      setPlacing(null);
      toast(from && Date.parse(from) > Date.now() ? "Scheduled for your homepage" : `Added to ${placeOf({ mime: file.mime, section: section as LibraryFile["section"] }) === "photos" ? "Photos" : "Files"} on your homepage`);
    }
  };
  const unpublish = async (f: LibraryFile) => {
    if (await send(`/api/v1/library/${f.id}`, "PATCH", { published: false })) { setPlacing(null); toast("Removed from your homepage"); }
  };
  const step = (by: number) => { const i = visible.findIndex((f) => f.id === open?.id); if (i >= 0) setOpen(visible[(i + by + visible.length) % visible.length]); };
  const bulk = async (method: string, body?: object) => {
    let failed = 0;
    for (const id of picked ?? []) if (!await send(`/api/v1/library/${id}`, method, body, false)) failed++;
    await load(false);
    if (failed) setError(`${failed} of ${picked?.length} changes failed.`);
    setPicked(null);
  };

  // Some browsers only open the file picker right after a key press, so leave the Add button focused too.
  useCreate("library", () => { document.querySelector<HTMLButtonElement>(".head .add")?.focus(); picker.current?.click(); });
  const input = <input ref={picker} type="file" multiple hidden onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = ""; }} />;
  // The picker is there while loading too, so the shortcut does not wait for the file list.
  if (loading && !files.length) return <><h1>Library</h1>{input}<Skeleton lines={5} /></>;

  return <section onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files); }}>
    <Head title="Library" onAdd={() => picker.current?.click()} />
    {input}
    {error && <ErrorNote text={error} />}
    <div className="segments tabs" role="group" aria-label="File type">{TABS.filter((t) => t !== "Notes" || can("notes")).map((t) => <button type="button" key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    <p className="muted lib-status" role="status">{status}</p>
    {tab === "Notes" ? (!notes ? <Skeleton /> : !notes.length ? <Empty title="No notes yet" hint="Text and Markdown files you add here are saved as notes." /> :
      <ul className="notes">{notes.map((n) => <li className="note-card" key={n.id}><Link className="note-main" href="/notes">
        <strong>{n.name.replace(/\.md$/i, "")}</strong>{(guest ? !!n.lock_hash : readLocks()[n.id]) ? <LockedPreview /> : <span className="note-text">{excerpt(n.content) || "Empty note"}</span>}
      </Link></li>)}</ul>) : <>
      {files.length > 0 && <>
        <div className="toolbar">
          <Search value={query} onChange={setQuery} />
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest</option><option value="name">Name</option><option value="size">Largest</option></select>
          <LayoutToggle view={view} onChange={choose} />
        </div>
        <div className="bar">
          <div className="inline-actions">
            <Button aria-pressed={favorites} onClick={() => setFavorites(!favorites)}>Favorites</Button>
            {!guest && <><Button aria-pressed={trash} onClick={() => { setTrash(!trash); setPicked(null); }}>Trash</Button>
            {!trash && <Button onClick={() => setPicked(picked ? null : [])}>{picked ? "Cancel selection" : "Select"}</Button>}</>}
          </div>
          {!!picked?.length && <div className="inline-actions">
            <span className="muted">{picked.length} selected</span>
            <Button onClick={() => void bulk("PATCH", { favorite: true })}>Favorite</Button>
            <Button onClick={() => void bulk("PATCH", { published: true, show_from: null })}>Add to homepage</Button>
            <Button onClick={() => void bulk("PATCH", { published: false })}>Remove from homepage</Button>
            <Button className="trash-clear" onClick={() => void bulk("DELETE")}>Move to trash</Button>
          </div>}
        </div>
      </>}
      <ul className={`tiles ${view}`}>{visible.map((f) => {
        const url = `/blob/files/${f.id}`, path = `/api/v1/library/${f.id}`;
        const picture = isPicture(f.mime) && !f.deleted_at;
        return <Card key={f.id} selected={picked?.includes(f.id)} url={picture ? url : null} image={picture ? url : null} title={f.name}
          sub={[picked?.includes(f.id) && "✓ Selected", !!f.favorite && "★", whereIs(f), f.pathname.startsWith("koofr/") ? "Koofr" : "Vercel Blob", size(f.size)].filter(Boolean).join(" · ")}
          onOpen={() => { if (f.deleted_at) return; if (picked) setPicked(picked.includes(f.id) ? picked.filter((i) => i !== f.id) : [...picked, f.id]); else setOpen(f); }}>
          {f.deleted_at ? <>
            <IconButton icon="refresh" label="Restore" onClick={() => void send(path, "PATCH", { restore: true })} />
            <IconButton icon="trash" label="Delete forever" className="danger" onClick={() => void send(`/blob/upload?id=${f.id}`, "DELETE")} />
          </> : <>
            {!guest && <IconButton icon="edit" label="Edit" onClick={() => setEditing({ id: f.id, name: f.name, description: f.description })} />}
            <IconButton icon="download" label="Download" onClick={() => window.location.assign(`${url}?download`)} />
            {!guest && <IconButton icon="home" label={f.published ? "Homepage settings" : "Add to homepage"} aria-pressed={!!f.published} onClick={() => place(f)} />}
            {!!f.published && !scheduled(f) && <CopyButton text={`${window.location.origin}${url}`} label="Copy public link" icon="link" />}
            {!guest && <More>
              <button type="button" onClick={() => void send(path, "PATCH", { favorite: !f.favorite })}>{f.favorite ? "Unfavorite" : "Favorite"}</button>
              {isNote(f.name) && <button type="button" onClick={() => void move(f)}>Move to Notes</button>}
              <button type="button" className="danger" onClick={() => void remove(f)}>Delete</button>
            </More>}
          </>}
        </Card>;
      })}</ul>
      {!visible.length && !error && (!files.length ? <Empty title="No files yet" hint="Drop files here, or add them from your device." action="Add files" onAction={() => picker.current?.click()} />
        : <p className="muted">{query ? "Nothing matches your search." : trash ? "Trash is empty." : "No files in this view."}</p>)}
    </>}
    {usage && <details className="storage">
      <summary><span>{usage.limit ? `${size(usage.used)} of ${size(usage.limit)} used` : `${size(usage.used)} used`}{level ? `. Storage is at ${level}% or more.` : ""}</span></summary>
      {!!usage.limit && <progress max={usage.limit} value={usage.used} />}
      {TABS.slice(1).filter((t) => t !== "Notes").map((t) => <div className="row" key={t}><span>{t}</span><span className="muted">{size(live.filter((f) => category(f.mime) === t).reduce((n, f) => n + f.size, 0))}</span></div>)}
      {live.length > 0 && <h3>Largest files</h3>}
      {[...live].sort((a, b) => b.size - a.size).slice(0, 5).map((f) => <div className="row" key={f.id}><span>{f.name}</span><span className="muted">{size(f.size)}</span></div>)}
    </details>}
    {open && <Modal title={open.name} onClose={() => setOpen(null)}>
      {open.description && <p className="muted">{open.description}</p>}
      <Preview url={`/blob/files/${open.id}`} mime={open.mime} name={open.name} />
      <div className="dialog-actions">
        <Button onClick={() => step(-1)}>Previous</Button>
        <Button onClick={() => step(1)}>Next</Button>
        <a className="btn primary" href={`/blob/files/${open.id}?download`}>Download</a>
      </div>
    </Modal>}
    {placing && <Modal title="Show on homepage" onClose={() => setPlacing(null)}>
      <form onSubmit={publish}>
        <p className="muted after">{placing.file.name}. Anyone can see and download it once it shows.</p>
        {"section" in placing.file ? <>
          <label className="field"><span>Section</span><select className="input" value={placing.section} onChange={(e) => setPlacing({ ...placing, section: e.target.value })}>
            <option value="auto">Automatic ({isPicture(placing.file.mime) ? "Photos" : "Files"})</option>
            {isPicture(placing.file.mime) && <option value="photos">Photos</option>}
            <option value="files">Files</option>
          </select></label>
          <Field id="show-from" label="Show from (leave empty for now)" type="datetime-local" value={placing.from} onChange={(e) => setPlacing({ ...placing, from: e.target.value })} />
        </> : <p className="muted">Choosing a section and date needs the updated API.</p>}
        {off.includes(placeOf({ mime: placing.file.mime, section: placing.section as LibraryFile["section"] })) && <p className="notice">This section is switched off. Turn it on in <Link href="/admin?tab=homepage">Admin, Homepage, Layout</Link>.</p>}
        <p className="muted">Change the order of sections in <Link href="/admin?tab=homepage">Admin, Homepage, Layout</Link>.</p>
        <div className="dialog-actions">
          {!!placing.file.published && <Button onClick={() => void unpublish(placing.file)}>Remove from homepage</Button>}
          <Button primary type="submit">{placing.file.published ? "Save" : "Add to homepage"}</Button>
        </div>
      </form>
    </Modal>}
    {editing && <Modal title="Edit file" onClose={() => setEditing(null)}>
      <form onSubmit={save}>
        <Field id="file-name" label="Name" value={editing.name} required autoFocus onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
        <label className="field"><span>Description</span><textarea className="input" rows={3} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></label>
        <div className="dialog-actions"><Button primary type="submit" disabled={!editing.name.trim()}>Save changes</Button></div>
      </form>
    </Modal>}
  </section>;
}

function Preview({ url, mime, name }: { url: string; mime: string; name: string }) {
  const style = { display: "block", maxWidth: "100%", maxHeight: 320 };
  if (/^image\/(png|jpeg|gif|webp|avif)$/.test(mime)) return <a href={url} target="_blank"><img src={url} alt={name} loading="lazy" style={style} /></a>;
  if (mime.startsWith("audio/")) return <audio controls preload="none" src={url} style={{ display: "block" }} />;
  if (mime.startsWith("video/")) return <video controls preload="metadata" src={url} style={style} />;
  if (mime === "application/pdf" || /^text\/(plain|markdown)$/.test(mime)) return <a className="preview-link" href={url} target="_blank">Open preview</a>;
  return null;
}
