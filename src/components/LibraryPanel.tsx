"use client";
import { uploadPresigned } from "@vercel/blob/client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Head, Modal } from "./library";
import { IconButton, More } from "./icons";
import { getApi } from "@/lib/api";
import { category, warning, type LibraryFile } from "@/lib/library";

const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
const isNote = (name: string) => /\.(txt|md)$/i.test(name);
const TABS = ["All", "Photos", "Documents", "Notes", "Audio", "Videos", "Other"];
async function addNote(name: string, content: string) {
  const api = getApi();
  const vault = (await api.getVaults())[0] ?? await api.createVault("Notes");
  await api.createNote(vault.id, name.replace(/\.(txt|md)$/i, ""), content);
}
const csrf = async () => (await (await fetch("/api/v1/auth/session", { cache: "no-store" })).json()).data.csrf_token as string;

export function LibraryPanel() {
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [usage, setUsage] = useState<{ used: number; limit: number | null } | null>(null);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [trash, setTrash] = useState(false);
  const [tab, setTab] = useState("All");
  const [open, setOpen] = useState<LibraryFile | null>(null);
  const [sort, setSort] = useState("new");
  const [favorites, setFavorites] = useState(false);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [notes, setNotes] = useState<{ id: string; name: string }[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (tab !== "Notes") return;
    void (async () => { const api = getApi(); setNotes((await Promise.all((await api.getVaults()).map((v) => api.getNotes(v.id)))).flat()); })()
      .catch(() => setStatus("Could not load notes."));
  }, [tab]);

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/library", { cache: "no-store" });
    if (!res.ok) return setStatus("Could not load the Library. Sign in and try again.");
    setFiles((await res.json()).data);
    const u = await fetch("/blob/upload", { cache: "no-store" });
    setUsage(u.ok ? await u.json() : null);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const send = async (url: string, method: string, body?: object) => {
    const res = await fetch(url, { method, headers: { "X-CSRF-Token": await csrf() }, body: body && JSON.stringify(body) });
    setStatus(res.ok ? "" : "That change failed.");
    await load();
  };
  const add = async (list: FileList) => {
    for (const f of Array.from(list)) {
      if (isNote(f.name)) {
        try { await addNote(f.name, await f.text()); setStatus(`${f.name} was added to Notes.`); }
        catch { setStatus(`${f.name} could not be saved as a note.`); }
        continue;
      }
      try {
        const token = await csrf();
        const mime = f.type || (f.name.endsWith(".md") ? "text/markdown" : "application/octet-stream");
        // The Blob SDK retries rejected uploads from 0%, so stop as soon as progress falls back.
        const stop = new AbortController();
        let best = 0;
        const blob = await uploadPresigned(`library/${crypto.randomUUID()}/${f.name.replace(/[?#]|\.\./g, "_")}`, f, {
          access: "private", handleUploadUrl: "/blob/upload", clientPayload: token, contentType: mime, multipart: f.size > 5e6, abortSignal: stop.signal,
          onUploadProgress: (p) => { if (p.percentage < best - 20) stop.abort(); best = Math.max(best, p.percentage); setStatus(`${f.name}: ${Math.round(p.percentage)}%`); },
        });
        await send("/api/v1/library", "POST", { pathname: blob.pathname, name: f.name, mime, size: f.size });
      } catch { setStatus(`${f.name} was not uploaded. Check that a private Blob store is connected, then redeploy.`); return; }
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
    } catch { setStatus(`${f.name} could not be moved to Notes.`); }
  };
  const visible = shown.filter((f) => (tab === "All" || category(f.mime) === tab) && (!favorites || f.favorite));
  if (sort === "name") visible.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "size") visible.sort((a, b) => b.size - a.size);
  const live = files.filter((f) => !f.deleted_at);
  const step = (by: number) => { const i = visible.findIndex((f) => f.id === open?.id); if (i >= 0) setOpen(visible[(i + by + visible.length) % visible.length]); };
  const bulk = async (method: string, body?: object) => {
    for (const id of picked ?? []) await send(`/api/v1/library/${id}`, method, body);
    setPicked(null);
  };

  return <section onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files); }}>
    <Head title="Library" onAdd={() => picker.current?.click()} />
    <input ref={picker} type="file" multiple hidden onChange={(e) => { if (e.target.files) void add(e.target.files); }} />
    <div className="segments tabs" role="group" aria-label="File type">{TABS.map((t) => <button type="button" key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    <p className="muted">{!usage ? "Storage usage unavailable" : usage.limit ? `${mb(usage.used)} of ${mb(usage.limit)} used` : `${mb(usage.used)} used`}{level ? `. Storage is at ${level}% or more.` : ""}</p>
    <details className="muted"><summary>Largest files and types</summary>
      <p>{TABS.slice(1).filter((t) => t !== "Notes").map((t) => `${t} ${mb(live.filter((f) => category(f.mime) === t).reduce((n, f) => n + f.size, 0))}`).join(" · ")}</p>
      <ol>{[...live].sort((a, b) => b.size - a.size).slice(0, 5).map((f) => <li key={f.id}>{f.name} · {mb(f.size)}</li>)}</ol>
    </details>
    <p role="status">{status}</p>
    {tab === "Notes" ? <ul>{notes.map((n) => <li key={n.id}><Link href="/notes">{n.name}</Link></li>)}{!notes.length && <li className="muted">No notes yet.</li>}</ul> : <>
      <input className="input" type="search" aria-label="Search files" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
      <button type="button" aria-pressed={trash} onClick={() => setTrash(!trash)}>{trash ? "Back to files" : "View trash"}</button>
      {" "}<select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest</option><option value="name">Name</option><option value="size">Largest</option></select>
      <button type="button" aria-pressed={favorites} onClick={() => setFavorites(!favorites)}>Favorites</button>
      {!trash && <button type="button" onClick={() => setPicked(picked ? null : [])}>{picked ? "Cancel" : "Select"}</button>}
      {!!picked?.length && <>
        <button type="button" onClick={() => void bulk("PATCH", { favorite: true })}>Favorite {picked.length}</button>
        <button type="button" onClick={() => void bulk("PATCH", { published: false })}>Unpublish</button>
        <button type="button" onClick={() => void bulk("DELETE")}>Move to trash</button>
      </>}
      <ul className="tiles lib">{visible.map((f) => {
        const url = `/blob/files/${f.id}`, path = `/api/v1/library/${f.id}`;
        const picture = /^image\/(png|jpeg|gif|webp|avif)$/.test(f.mime) && !f.deleted_at;
        return <Card key={f.id} selected={picked?.includes(f.id)} url={picture ? url : null} image={picture ? url : null} title={f.name}
          sub={`${picked?.includes(f.id) ? "✓ Selected · " : ""}${f.published ? "On homepage" : "Private"} · ${mb(f.size)}`}
          onOpen={() => { if (f.deleted_at) return; if (picked) setPicked(picked.includes(f.id) ? picked.filter((i) => i !== f.id) : [...picked, f.id]); else setOpen(f); }}>
          {f.deleted_at ? <>
            <button type="button" onClick={() => void send(path, "PATCH", { restore: true })}>Restore</button>
            <button type="button" className="danger" onClick={() => confirm("Delete forever?") && void send(`/blob/upload?id=${f.id}`, "DELETE")}>Delete forever</button>
          </> : <>
            <IconButton icon="download" label="Download" onClick={() => window.location.assign(`${url}?download`)} />
            <IconButton icon={f.published ? "homeOff" : "home"} label={f.published ? "Remove from homepage" : "Add to homepage"} aria-pressed={!!f.published} onClick={() => void send(path, "PATCH", { published: !f.published })} />
            <More>
              <button type="button" onClick={() => void send(path, "PATCH", { favorite: !f.favorite })}>{f.favorite ? "Unfavorite" : "Favorite"}</button>
              <button type="button" onClick={() => { const name = prompt("Name", f.name); if (name) void send(path, "PATCH", { name }); }}>Rename</button>
              <button type="button" onClick={() => { const d = prompt("Description", f.description); if (d !== null) void send(path, "PATCH", { description: d }); }}>Edit description</button>
              {isNote(f.name) && <button type="button" onClick={() => void move(f)}>Move to Notes</button>}
              <button type="button" className="danger" onClick={() => void send(path, "DELETE")}>Delete</button>
            </More>
          </>}
        </Card>;
      })}</ul>
      {!visible.length && <p className="muted">{trash ? "Trash is empty." : "Nothing here yet. Press + or drop files."}</p>}
    </>}
    {open && <Modal title={open.name} onClose={() => setOpen(null)}>
      {open.description && <p className="muted">{open.description}</p>}
      <Preview url={`/blob/files/${open.id}`} mime={open.mime} name={open.name} />
      <p><button type="button" onClick={() => step(-1)}>← Previous</button> <button type="button" onClick={() => step(1)}>Next →</button> <a href={`/blob/files/${open.id}?download`}>Download</a></p>
    </Modal>}
  </section>;
}

export function Preview({ url, mime, name }: { url: string; mime: string; name: string }) {
  const style = { display: "block", maxWidth: "100%", maxHeight: 320 };
  if (/^image\/(png|jpeg|gif|webp|avif)$/.test(mime)) return <a href={url} target="_blank"><img src={url} alt={name} loading="lazy" style={style} /></a>;
  if (mime.startsWith("audio/")) return <audio controls preload="none" src={url} style={{ display: "block" }} />;
  if (mime.startsWith("video/")) return <video controls preload="metadata" src={url} style={style} />;
  if (mime === "application/pdf" || /^text\/(plain|markdown)$/.test(mime)) return <a href={url} target="_blank" style={{ display: "block" }}>Preview</a>;
  return null;
}
