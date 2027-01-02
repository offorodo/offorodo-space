"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CopyButton, ErrorNote, Head, Modal, Search } from "./library";
import { LibraryPanel } from "./LibraryPanel";
import { useAccess } from "./Access";
import { useCreate } from "./Shortcuts";
import { Button, Empty, Field, Skeleton } from "./ui";
import { Icon, IconButton, LayoutToggle, More } from "./icons";
import { toast } from "./toast";
import { askConfirm } from "./ask";
import { driveOp, driveUrl, csrf, shownName, trashName, uploadToDrive, validName, type Entry } from "@/lib/drive";

type Listing = { entries: Entry[]; dav: { url: string; user: string } };
type Item = Entry & { path: string };
const size = (n: number) => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;
const why = (e: unknown) => e instanceof Error ? e.message : "Something went wrong.";

async function listing(path: string): Promise<Listing> {
  const res = await fetch(`/api/v1/drive?${new URLSearchParams({ path })}`, { cache: "no-store" });
  if (!res.ok) throw new Error(res.status === 503 ? "Koofr is not set up on the API." : res.status === 404 ? "That folder is gone." : "Could not open the Drive. Check your connection.");
  return (await res.json()).data;
}

/** The Library: a file manager over Koofr for the owner. Guests keep the plain file list. */
export function Library() {
  const { guest } = useAccess();
  const [mode, setMode] = useState<"drive" | "shared">("drive");
  if (guest) return <LibraryPanel />;
  const tabs = <div className="segments tabs drive-modes" role="group" aria-label="Library view">
    <button type="button" aria-pressed={mode === "drive"} onClick={() => setMode("drive")}>Drive</button>
    <button type="button" aria-pressed={mode === "shared"} onClick={() => setMode("shared")}>Homepage &amp; older files</button>
  </div>;
  return mode === "drive" ? <Drive tabs={tabs} /> : <>{tabs}<LibraryPanel upload={(f, progress) => uploadToDrive("Drive", f, progress)} /></>;
}

function Drive({ tabs }: { tabs: React.ReactNode }) {
  const [folder, setFolder] = useState("Drive");
  const [data, setData] = useState<Listing | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("name");
  const [view, setView] = useState<string>("rows");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [open, setOpen] = useState<Item | null>(null);
  const [naming, setNaming] = useState<{ item: Item | null; name: string } | null>(null);
  const [moving, setMoving] = useState<Item[] | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const trash = folder === "Trash";
  // A slow reply for a folder already left must not replace the one on screen.
  const current = useRef(folder);
  current.current = folder;

  const load = useCallback(async (path: string) => {
    try {
      const next = await listing(path);
      if (current.current === path) { setData(next); setError(""); }
    } catch (e) { if (current.current === path) { setData((d) => d ? { ...d, entries: [] } : d); setError(why(e)); } }
  }, []);
  useEffect(() => { void load(folder); }, [folder, load]);
  useEffect(() => { try { setView(localStorage.getItem("view:Drive") ?? "rows"); } catch { /* storage blocked */ } }, []);
  const choose = (next: string) => { setView(next); try { localStorage.setItem("view:Drive", next); } catch { /* storage blocked */ } };
  const go = (path: string) => { setData((d) => d ? { ...d, entries: [] } : d); setFolder(path); setQuery(""); setPicked(null); setStatus(""); };

  const add = async (list: File[]) => {
    const into = trash ? "Drive" : folder;
    const failed: string[] = [];
    for (const f of list) {
      try { setStatus(`Uploading ${f.name}…`); await uploadToDrive(into, f, (p) => setStatus(`${f.name}: ${p}%`)); }
      catch (e) { failed.push(`${f.name} was not uploaded. ${why(e)}`); }
    }
    setStatus("");
    await load(current.current);
    if (failed.length) setError(failed.join(" "));
    else toast(list.length === 1 ? "Uploaded to Koofr" : `${list.length} files uploaded to Koofr`);
  };
  /** Runs one change per item, reloads, and reports what failed. */
  const each = async (items: Item[], change: (i: Item) => Promise<void>, done: string) => {
    const failed: string[] = [];
    for (const item of items) {
      try { setStatus(`Working on ${shownName(item.name)}…`); await change(item); }
      catch (e) { failed.push(`${shownName(item.name)}: ${why(e)}`); }
    }
    setStatus(""); setPicked(null);
    await load(current.current);
    if (failed.length) setError(failed.join(" "));
    else toast(done);
  };
  const toTrash = (items: Item[]) => void each(items, (i) => driveOp("move", { from: i.path, to: `Trash/${trashName(i.name)}` }), "Moved to Trash");
  const restore = (item: Item) => void each([item], (i) => driveOp("move", { from: i.path, to: `Drive/${shownName(i.name)}` }), "Restored to the Drive");
  const destroy = async (items: Item[]) => {
    if (!await askConfirm(`Delete ${items.length === 1 ? shownName(items[0].name) : `${items.length} items`} for good?`, { message: "This cannot be undone.", ok: "Delete", danger: true })) return;
    await each(items, async (i) => {
      const res = await fetch(`/api/v1/drive?${new URLSearchParams({ path: i.path })}`, { method: "DELETE", headers: { "X-CSRF-Token": await csrf() } });
      if (!res.ok) throw new Error(`Error ${res.status}.`);
    }, "Deleted");
  };
  const share = async (item: Item) => {
    if (!await askConfirm(`Put ${item.name} on your homepage?`, { message: "A copy becomes public. Anyone can see and download it.", ok: "Make public" })) return;
    try {
      setStatus(`Copying ${item.name}…`);
      const res = await fetch("/api/v1/drive/share", { method: "POST", headers: { "X-CSRF-Token": await csrf() }, body: JSON.stringify({ path: item.path }) });
      if (!res.ok) throw new Error(`Error ${res.status}.`);
      const id = (await res.json()).data.id;
      const shown = await fetch(`/api/v1/library/${id}`, { method: "PATCH", headers: { "X-CSRF-Token": await csrf() }, body: JSON.stringify({ published: true }) });
      setStatus("");
      if (!shown.ok) throw new Error("The copy was made but is still private. Publish it under Homepage & older files.");
      toast("Added to your homepage");
    } catch (e) { setStatus(""); setError(why(e)); }
  };
  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!naming) return;
    const name = naming.name.trim();
    if (!validName(name)) return;
    try {
      if (naming.item) await driveOp("move", { from: naming.item.path, to: `${folder}/${name}` });
      else await driveOp("folder", { path: `${folder}/${name}` });
      setNaming(null);
      await load(folder);
    } catch (err) { setNaming(null); setError(why(err)); }
  };

  useCreate("library", () => { document.querySelector<HTMLButtonElement>(".head .add")?.focus(); picker.current?.click(); });

  const items: Item[] = (data?.entries ?? []).map((e) => ({ ...e, path: `${folder}/${e.name}` }))
    .filter((e) => shownName(e.name).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => Number(b.dir) - Number(a.dir) || (sort === "new" ? (b.modified ?? "").localeCompare(a.modified ?? "") : sort === "size" ? b.size - a.size : shownName(a.name).localeCompare(shownName(b.name), undefined, { numeric: true })));
  const chosen = items.filter((i) => picked?.includes(i.path));
  const toggle = (path: string) => setPicked((p) => p?.includes(path) ? p.filter((x) => x !== path) : [...p ?? [], path]);
  const crumbs = folder.split("/");

  return <section className="drive" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(Array.from(e.dataTransfer.files)); }}>
    <Head title="Library" onAdd={() => picker.current?.click()} />
    <input ref={picker} type="file" multiple hidden onChange={(e) => { const list = Array.from(e.target.files ?? []); e.target.value = ""; if (list.length) void add(list); }} />
    {tabs}
    <nav className="crumbs" aria-label="Folder">{crumbs.map((part, i) => <span key={i}>{i > 0 && <span className="muted" aria-hidden="true">/</span>}
      <button type="button" aria-current={i === crumbs.length - 1 ? "page" : undefined} onClick={() => go(crumbs.slice(0, i + 1).join("/"))}>{part}</button></span>)}</nav>
    {error && <><ErrorNote text={error} /><Button onClick={() => void load(folder)}>Try again</Button></>}
    <p className="muted lib-status" role="status">{status}</p>
    <div className="toolbar">
      <Search value={query} onChange={setQuery} />
      <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}><option value="name">Name</option><option value="new">Newest</option><option value="size">Largest</option></select>
      <LayoutToggle view={view} onChange={choose} />
    </div>
    <div className="bar">
      <div className="inline-actions">
        {!trash && <Button onClick={() => setNaming({ item: null, name: "" })}>New folder</Button>}
        <Button onClick={() => setPicked(picked ? null : [])}>{picked ? "Cancel selection" : "Select"}</Button>
        <Button aria-pressed={trash} onClick={() => go(trash ? "Drive" : "Trash")}>Trash</Button>
      </div>
      {!!chosen.length && <div className="inline-actions">
        <span className="muted">{chosen.length} selected</span>
        {!trash && <><Button onClick={() => setMoving(chosen)}>Move</Button><Button className="trash-clear" onClick={() => toTrash(chosen)}>Move to Trash</Button></>}
        {folder.startsWith("Trash") && <Button className="trash-clear" onClick={() => void destroy(chosen)}>Delete forever</Button>}
      </div>}
    </div>
    {!data && !error ? <Skeleton lines={5} /> : <ul className={`tiles ${view}`}>{items.map((item) => {
      const name = shownName(item.name);
      const picture = !item.dir && /^image\/(png|jpeg|gif|webp|avif)$/.test(item.mime) && item.size < 5e6;
      return <Card key={item.path} title={name} selected={picked?.includes(item.path)} url={null} image={picture ? driveUrl(item.path) : null}
        art={item.dir ? <Icon name="folder" /> : undefined}
        sub={[picked?.includes(item.path) && "✓ Selected", item.dir ? "Folder" : size(item.size), item.modified && new Date(item.modified).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")}
        onOpen={() => picked ? toggle(item.path) : item.dir ? go(item.path) : setOpen(item)}>
        {trash ? <>
          <IconButton icon="refresh" label="Restore" onClick={() => restore(item)} />
          <IconButton icon="trash" label="Delete forever" className="danger" onClick={() => void destroy([item])} />
        </> : <>
          {!item.dir && <IconButton icon="download" label="Download" onClick={() => window.location.assign(driveUrl(item.path, true))} />}
          {!folder.startsWith("Trash") && <More>
            <button type="button" onClick={() => setNaming({ item, name: item.name })}>Rename</button>
            <button type="button" onClick={() => setMoving([item])}>Move to…</button>
            {!item.dir && <button type="button" onClick={() => void share(item)}>Add to homepage</button>}
            <button type="button" className="danger" onClick={() => toTrash([item])}>Move to Trash</button>
          </More>}
        </>}
      </Card>;
    })}</ul>}
    {data && !items.length && !error && (query ? <p className="muted">Nothing here matches your search.</p> : trash ? <p className="muted">Trash is empty.</p>
      : <Empty title="This folder is empty" hint="Drop files here, or add them from your device. Anything you upload is saved to Koofr." action="Add files" onAction={() => picker.current?.click()} />)}
    {data && <details className="storage">
      <summary><span>Open with WebDAV</span></summary>
      <p className="muted">In your file app, add a WebDAV server with this address and your Koofr email. For the password, create an app password in Koofr under Preferences, Password.</p>
      <div className="row"><span className="dav">{data.dav.url}</span><CopyButton text={data.dav.url} label="Copy address" icon="copy" /></div>
      <div className="row"><span className="dav">{data.dav.user}</span><CopyButton text={data.dav.user} label="Copy username" icon="copy" /></div>
    </details>}
    {open && <Modal title={open.name} onClose={() => setOpen(null)}>
      <Preview item={open} />
      <div className="dialog-actions"><a className="btn primary" href={driveUrl(open.path, true)}>Download</a></div>
    </Modal>}
    {naming && <Modal title={naming.item ? "Rename" : "New folder"} onClose={() => setNaming(null)}>
      <form onSubmit={saveName}>
        <Field id="drive-name" label="Name" value={naming.name} required autoFocus onChange={(e) => setNaming({ ...naming, name: e.target.value })} />
        <div className="dialog-actions"><Button primary type="submit" disabled={!validName(naming.name.trim())}>{naming.item ? "Rename" : "Create folder"}</Button></div>
      </form>
    </Modal>}
    {moving && <MoveTo items={moving} onClose={() => setMoving(null)} onMove={(to) => { const list = moving; setMoving(null); void each(list, (i) => driveOp("move", { from: i.path, to: `${to}/${i.name}` }), "Moved"); }} />}
  </section>;
}

/** Walk the folders and pick where to put things. */
function MoveTo({ items, onClose, onMove }: { items: Item[]; onClose: () => void; onMove: (folder: string) => void }) {
  const [at, setAt] = useState("Drive");
  const [folders, setFolders] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setFolders(null); setError("");
    listing(at).then((l) => { if (live) setFolders(l.entries.filter((e) => e.dir).map((e) => e.name).sort()); })
      .catch((e) => { if (live) { setFolders([]); setError(why(e)); } });
    return () => { live = false; };
  }, [at]);
  // A folder cannot go inside itself, and moving to where it already is does nothing.
  const blocked = items.some((i) => at === i.path || at.startsWith(`${i.path}/`) || at === i.path.slice(0, i.path.lastIndexOf("/")));
  return <Modal title={items.length === 1 ? `Move ${items[0].name}` : `Move ${items.length} items`} onClose={onClose}>
    <p className="muted">To: {at}</p>
    {error && <ErrorNote text={error} />}
    <div className="move-list">
      {at !== "Drive" && <Button onClick={() => setAt(at.slice(0, at.lastIndexOf("/")))}>Up one folder</Button>}
      {!folders ? <Skeleton /> : folders.filter((f) => !items.some((i) => i.path === `${at}/${f}`)).map((f) => <Button key={f} onClick={() => setAt(`${at}/${f}`)}>{f}</Button>)}
    </div>
    <div className="dialog-actions"><Button primary disabled={blocked} onClick={() => onMove(at)}>Move here</Button></div>
  </Modal>;
}

function Preview({ item }: { item: Item }) {
  const url = driveUrl(item.path), style = { display: "block", maxWidth: "100%", maxHeight: 320 };
  if (/^image\/(png|jpeg|gif|webp|avif)$/.test(item.mime)) return <a href={url} target="_blank"><img src={url} alt={item.name} style={style} /></a>;
  if (item.mime.startsWith("audio/")) return <audio controls preload="none" src={url} style={{ display: "block" }} />;
  if (item.mime.startsWith("video/")) return <video controls preload="metadata" src={url} style={style} />;
  if (item.mime === "application/pdf" || /^text\/(plain|markdown)$/.test(item.mime)) return <a className="preview-link" href={url} target="_blank">Open preview</a>;
  return <p className="muted">No preview for this type. Download it to open it.</p>;
}
