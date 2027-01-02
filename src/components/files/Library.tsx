"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAccess } from "../Access";
import { useCreate } from "../Shortcuts";
import { useStored } from "../useStored";
import { CopyButton, Modal, Search } from "../library";
import { Icon, IconButton, LayoutToggle } from "../icons";
import { Button, Empty, Field } from "../ui";
import { toast } from "../toast";
import { askConfirm } from "../ask";
import { getApi } from "@/lib/api";
import { csrf, driveOp, driveUrl, trashName, uploadToDrive, validName } from "@/lib/drive";
import { isPicture, placeOf } from "@/lib/library";
import { Menu, Tree, type Action } from "./parts";
import { arrange, dateOf, fromEntry, fromRec, listing, sizeOf, typeOf, why, type Item, type Listing, type Rec, type Sort } from "./data";
import "./files.css";

const DRAG = "application/x-offorodo-items";
const PLACES = { shared: "Published & older", favorites: "Favorites" } as const;
const parent = (p: string) => p.slice(0, p.lastIndexOf("/"));
const urlOf = (i: Item, download = false) => i.path ? driveUrl(i.path, download) : `/blob/files/${i.rec!.id}${download ? "?download" : ""}`;
const call = async (url: string, method: string, body?: object) => {
  const res = await fetch(url, { method, headers: { "X-CSRF-Token": await csrf() }, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`Error ${res.status}.`);
  return res;
};
const patch = (r: Rec, body: object) => call(`/api/v1/library/${r.id}`, "PATCH", body);
type Upload = { id: string; file: File; into: string; percent: number; error?: string };
type Dialog = { kind: "preview"; item: Item } | { kind: "name"; item?: Item; name: string; description: string }
  | { kind: "move"; items: Item[]; to: string } | { kind: "publish"; rec: Rec; section: string; from: string } | { kind: "dav" };
/** An ISO date in the form a datetime-local input expects. */
const local = (iso: string) => new Date(Date.parse(iso) - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function Library() {
  const { guest, can } = useAccess();
  const [at, setAt] = useState(guest ? "shared" : "Drive");
  const inDrive = !guest && (at === "Drive" || at.startsWith("Drive/"));
  const inTrash = at === "Trash" || at.startsWith("Trash/");
  const [drive, setDrive] = useState<{ path: string; data?: Listing; error?: string }>({ path: "" });
  const [records, setRecords] = useStored<Rec[]>("files", []);
  const [recState, setRecState] = useState<"loading" | "ok" | "error">("loading");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [up, setUp] = useState(true);
  const [view, setView] = useState("tiles");
  const [picked, setPicked] = useState<string[]>([]);
  const [menu, setMenu] = useState<{ x: number; y: number; items: Item[] } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [side, setSide] = useState(false);
  const [over, setOver] = useState(false);
  const [version, setVersion] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const anchor = useRef("");
  const here = useRef(at);
  here.current = at;
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const loadDrive = useCallback(async (path: string) => {
    try { const data = await listing(path); if (here.current === path) setDrive({ path, data }); }
    catch (e) { if (here.current === path) setDrive({ path, error: why(e) }); }
  }, []);
  const loadRecords = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/library", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setRecords((await res.json()).data); setRecState("ok");
    } catch { setRecState("error"); }
  }, [setRecords]);
  const reload = useCallback(async () => {
    const path = here.current;
    setVersion((v) => v + 1);
    await Promise.all([path.startsWith("Drive") || path.startsWith("Trash") ? loadDrive(path) : null, loadRecords()]);
  }, [loadDrive, loadRecords]);
  useEffect(() => { void loadRecords(); }, [loadRecords]);
  useEffect(() => { if (inDrive || inTrash) void loadDrive(at); }, [at, inDrive, inTrash, loadDrive]);
  useEffect(() => { try { setView(localStorage.getItem("view:Library") ?? "tiles"); } catch { /* storage blocked */ } }, []);
  const choose = (v: string) => { setView(v); try { localStorage.setItem("view:Library", v); } catch { /* storage blocked */ } };
  const go = (path: string) => { setAt(path); setPicked([]); setQuery(""); setError(""); setSide(false); };

  const fetched = drive.path === at ? drive : undefined;
  const loading = inDrive || inTrash ? !fetched : recState === "loading" && !records.length;
  const failed = inDrive || inTrash ? fetched?.error : recState === "error" && !records.length ? "Could not load the Library." : "";
  const all: Item[] = [
    ...(inDrive || inTrash ? (fetched?.data?.entries ?? []).map(fromEntry(at)) : []),
    ...records.filter((r) => at === "Trash" ? !!r.deleted_at : !r.deleted_at && (at === "shared" || (at === "favorites" && !!r.favorite))).map(fromRec),
  ];
  const items = arrange(all.filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase())), sort, up);
  const chosen = items.filter((i) => picked.includes(i.key));

  /** One change per item, then a reload and a report of what failed. */
  const each = async (list: Item[], change: (i: Item) => Promise<unknown>, done: string) => {
    const bad: string[] = [];
    setError("");
    for (const i of list) {
      setBusy(`Working on ${i.name}…`);
      try { await change(i); } catch (e) { bad.push(`${i.name}: ${why(e)}`); }
    }
    setBusy(""); setPicked([]);
    await reload();
    if (bad.length) setError(bad.join(" ")); else toast(done);
  };
  const moveTo = (list: Item[], to: string) => {
    const moving = list.filter((i) => i.path && parent(i.path) !== to && to !== i.path && !to.startsWith(`${i.path}/`));
    if (moving.length) void each(moving, (i) => driveOp("move", { from: i.path, to: `${to}/${i.name}` }), "Moved");
  };
  const trash = (list: Item[]) => void each(list, (i) => i.path ? driveOp("move", { from: i.path, to: `Trash/${trashName(i.name)}` }) : call(`/api/v1/library/${i.rec!.id}`, "DELETE"), "Moved to Trash");
  const restore = (list: Item[]) => void each(list, (i) => i.path ? driveOp("move", { from: i.path, to: `Drive/${i.name}` }) : patch(i.rec!, { restore: true }), "Restored");
  const destroy = async (list: Item[]) => {
    if (!await askConfirm(`Delete ${list.length === 1 ? list[0].name : `${list.length} items`} for good?`, { message: "This cannot be undone.", ok: "Delete", danger: true })) return;
    await each(list, (i) => call(i.path ? `/api/v1/drive?${new URLSearchParams({ path: i.path })}` : `/blob/upload?id=${i.rec!.id}`, "DELETE"), "Deleted");
  };
  const share = async (i: Item) => {
    if (!await askConfirm(`Put ${i.name} on your homepage?`, { message: "A copy becomes public. Anyone can see and download it.", ok: "Make public" })) return;
    await each([i], async () => {
      const res = await call("/api/v1/drive/share", "POST", { path: i.path });
      await call(`/api/v1/library/${(await res.json()).data.id}`, "PATCH", { published: true });
    }, "Added to your homepage");
  };
  const toNotes = (i: Item) => void each([i], async () => {
    const res = await fetch(urlOf(i));
    if (!res.ok) throw new Error(`Error ${res.status}.`);
    const api = getApi(), vault = (await api.getVaults())[0] ?? await api.createVault("Notes");
    await api.createNote(vault.id, i.name.replace(/\.(txt|md)$/i, ""), await res.text());
    await call(`/api/v1/library/${i.rec!.id}`, "DELETE");
  }, "Moved to Notes");
  const download = (list: Item[]) => list.filter((i) => !i.dir).forEach((i, n) => window.setTimeout(() => {
    const a = document.createElement("a"); a.href = urlOf(i, true); a.download = i.name; a.click();
  }, n * 400));

  /** Files go up one at a time, always to the Koofr Drive. */
  const send = (u: Upload) => {
    const set = (next: Partial<Upload>) => setUploads((list) => list.map((x) => x.id === u.id ? { ...x, ...next } : x));
    set({ error: undefined, percent: 0 });
    queue.current = queue.current.then(async () => {
      try { await uploadToDrive(u.into, u.file, (percent) => set({ percent })); set({ percent: 100 }); await reload(); }
      catch (e) { set({ error: why(e) }); }
    });
  };
  const add = (files: File[], into = here.current.startsWith("Drive") ? here.current : "Drive") => {
    if (guest) return;
    const next = files.map((file) => ({ id: crypto.randomUUID(), file, into, percent: 0 }));
    setUploads((list) => [...list, ...next]);
    next.forEach(send);
  };
  const dropOn = (to: string, e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setOver(false);
    const moved = e.dataTransfer.getData(DRAG);
    if (moved) return moveTo(items.filter((i) => (JSON.parse(moved) as string[]).includes(i.key)), to);
    // A dropped folder arrives as an entry that cannot be read as a file.
    const dirs = Array.from(e.dataTransfer.items).filter((i) => i.webkitGetAsEntry?.()?.isDirectory).length;
    add(Array.from(e.dataTransfer.files).filter((f) => f.size || f.type), to);
    if (dirs) setError("Folders cannot be dropped in. Create the folder here, then add its files.");
  };
  useCreate("library", () => { if (!guest) picker.current?.click(); });
  useEffect(() => { if (guest) setAt("shared"); }, [guest]);

  const actionsFor = (list: Item[]): Action[] => {
    const i = list[0], one = list.length === 1, drivey = list.every((x) => x.path), recs = list.every((x) => x.rec);
    const out: Action[] = [];
    const push = (label: string, icon: Action["icon"], run: () => void, danger?: boolean) => out.push({ label, icon, run, danger });
    if (one) push("Open", i.dir ? "folder" : "preview", () => openItem(i));
    if (list.some((x) => !x.dir)) push("Download", "download", () => download(list));
    if (guest) return out;
    if (inTrash) {
      push("Restore", "refresh", () => restore(list));
      push("Delete forever", "trash", () => void destroy(list), true);
      return out;
    }
    if (drivey) {
      if (one) push("Rename", "edit", () => setDialog({ kind: "name", item: i, name: i.name, description: "" }));
      push("Move to…", "folderOut", () => setDialog({ kind: "move", items: list, to: "Drive" }));
      if (one && !i.dir) push("Add to homepage", "home", () => void share(i));
    }
    if (recs) {
      const fav = list.every((x) => x.rec!.favorite);
      push(fav ? "Unfavorite" : "Favorite", "heart", () => void each(list, (x) => patch(x.rec!, { favorite: !fav }), "Saved"));
      if (one) {
        const r = i.rec!;
        push("Edit details", "edit", () => setDialog({ kind: "name", item: i, name: r.name, description: r.description }));
        push("Homepage settings", "home", () => setDialog({ kind: "publish", rec: r, section: r.section ?? "auto", from: r.show_from && Date.parse(r.show_from) > Date.now() ? local(r.show_from) : "" }));
        if (r.published && !(r.show_from && Date.parse(r.show_from) > Date.now())) push("Copy public link", "link", () => void navigator.clipboard.writeText(`${location.origin}/blob/files/${r.id}`).then(() => toast("Link copied"), () => setError("Could not copy the link.")));
        if (can("notes") && /\.(txt|md)$/i.test(r.name)) push("Move to Notes", "note", () => toNotes(i));
      } else {
        push("Add to homepage", "home", () => void each(list, (x) => patch(x.rec!, { published: true, show_from: null }), "Added to your homepage"));
        push("Remove from homepage", "homeOff", () => void each(list, (x) => patch(x.rec!, { published: false }), "Removed from your homepage"));
      }
    }
    push("Move to Trash", "trash", () => trash(list), true);
    return out;
  };
  const openItem = (i: Item) => { if (i.dir) go(i.path!); else if (!i.rec?.deleted_at) setDialog({ kind: "preview", item: i }); };
  const toggle = (key: string) => { anchor.current = key; setPicked((p) => p.includes(key) ? p.filter((k) => k !== key) : [...p, key]); };
  const click = (i: Item, e: React.MouseEvent) => {
    if (e.shiftKey && anchor.current) {
      const [a, b] = [items.findIndex((x) => x.key === anchor.current), items.findIndex((x) => x.key === i.key)].sort((x, y) => x - y);
      setPicked(items.slice(Math.max(a, 0), b + 1).map((x) => x.key));
    } else if (e.metaKey || e.ctrlKey || chosen.length) toggle(i.key);
    else openItem(i);
  };
  const keys = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("input, textarea, select, [role=dialog], [role=menu]")) return;
    if (e.key === "Escape") setPicked([]);
    else if ((e.metaKey || e.ctrlKey) && e.key === "a") { e.preventDefault(); setPicked(items.map((i) => i.key)); }
    else if (e.key === "Delete" && chosen.length && !guest) inTrash ? void destroy(chosen) : trash(chosen);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = dialog;
    if (!d || d.kind === "preview" || d.kind === "dav") return;
    setDialog(null);
    if (d.kind === "move") return moveTo(d.items, d.to);
    if (d.kind === "publish") return each([fromRec(d.rec)], () => patch(d.rec, { published: true, section: d.section, show_from: d.from ? new Date(d.from).toISOString() : null }), "Homepage updated");
    const name = d.name.trim();
    if (d.item?.rec) return each([d.item], () => patch(d.item!.rec!, { name, description: d.description }), "Saved");
    if (d.item && name === d.item.name) return;
    await each(d.item ? [d.item] : [{ key: name, name, dir: true, size: 0, mime: "", modified: null }],
      () => d.item ? driveOp("move", { from: d.item.path, to: `${parent(d.item.path!)}/${name}` }) : driveOp("folder", { path: `${at}/${name}` }), d.item ? "Renamed" : "Folder created");
  };

  const crumbs = at.split("/");
  const title = at in PLACES ? PLACES[at as keyof typeof PLACES] : crumbs.at(-1) === "Drive" ? "My files" : crumbs.at(-1)!;
  const place = (id: string, label: string, icon: Action["icon"]) => <li><div className="fm-node" aria-current={at === id || undefined}>
    <button type="button" className="fm-name" onClick={() => go(id)}><Icon name={icon} /><span>{label}</span></button></div></li>;

  return <section className="fm" onKeyDown={keys}
    onDragOver={(e) => { e.preventDefault(); if (!guest && e.dataTransfer.types.includes("Files")) setOver(true); }}
    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
    onDrop={(e) => { if (e.dataTransfer.types.includes("Files")) dropOn(inDrive ? at : "Drive", e); else { e.preventDefault(); setOver(false); } }}>
    <input ref={picker} type="file" multiple hidden onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
    <header className="fm-head"><h1>Library</h1>{!guest && <><Button disabled={!inDrive} onClick={() => setDialog({ kind: "name", name: "", description: "" })}>New folder</Button><Button primary onClick={() => picker.current?.click()}>Upload</Button></>}</header>
    <div className="fm-body">
      {side && <div className="fm-scrim" onClick={() => setSide(false)} />}
      <nav className={side ? "fm-side open" : "fm-side"} aria-label="Folders">
        <ul>
          {!guest && <Tree path="Drive" label="My files" at={at} version={version} onPick={go} onDropOn={dropOn} open />}
          {place("shared", PLACES.shared, "globe")}
          {!guest && <>{place("favorites", PLACES.favorites, "heart")}{place("Trash", "Trash", "trash")}</>}
        </ul>
        {!guest && <button type="button" className="fm-dav" onClick={() => setDialog({ kind: "dav" })}>Open with WebDAV</button>}
      </nav>
      <div className="fm-main">
        <div className="fm-crumbs">
          <button type="button" className="fm-folders" onClick={() => setSide(true)} aria-label="Show folders"><Icon name="folder" /></button>
          <nav aria-label="Breadcrumb">{at in PLACES ? <span>{title}</span> : crumbs.map((c, n) => {
            const path = crumbs.slice(0, n + 1).join("/");
            return <button type="button" key={path} aria-current={path === at ? "page" : undefined} onClick={() => go(path)}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => c !== "Trash" && !inTrash && dropOn(path, e)}>{c === "Drive" ? "My files" : c.replace(/^\d{10,}~/, "")}</button>;
          })}</nav>
        </div>
        <div className="toolbar">
          <Search value={query} onChange={setQuery} />
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="name">Name</option><option value="modified">Modified</option><option value="size">Size</option><option value="type">Type</option></select>
          <button type="button" className="tool-icon" onClick={() => setUp(!up)} aria-label={up ? "Sort descending" : "Sort ascending"} title={up ? "Ascending" : "Descending"}>{up ? "↑" : "↓"}</button>
          <LayoutToggle view={view} onChange={choose} />
          <IconButton className="tool-icon" icon="refresh" label="Refresh" onClick={() => void reload()} />
        </div>
        <div className="fm-status" role="status">
          {chosen.length ? <><strong>{chosen.length} selected</strong>
            <Button onClick={() => setPicked(items.map((i) => i.key))}>All</Button>
            <Button onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4, items: chosen }); }}>Actions</Button>
            <Button onClick={() => setPicked([])}>Clear</Button></>
            : <span className="muted">{busy || (loading ? "Loading…" : `${items.length} ${items.length === 1 ? "item" : "items"}`)}</span>}
        </div>
        {error && <div className="notice" role="alert">{error} <Button onClick={() => setError("")}>Dismiss</Button></div>}
        {loading ? <ul className={`fm-items ${view}`} aria-hidden="true">{Array.from({ length: 8 }, (_, n) => <li key={n} className="fm-item"><span className="fm-thumb skel" /><span className="skel" /></li>)}</ul>
          : failed ? <div className="empty" role="alert"><strong>Something went wrong</strong><p className="muted">{failed}</p><Button primary onClick={() => void reload()}>Try again</Button></div>
          : !items.length ? (query ? <Empty title="No matches" hint={`Nothing in ${title} matches “${query}”.`} action="Clear search" onAction={() => setQuery("")} />
            : inDrive ? <Empty title="This folder is empty" hint="Drop files here or upload them. They are saved to Koofr." action="Upload files" onAction={() => picker.current?.click()} />
            : <Empty title={`Nothing in ${title}`} hint="Files will appear here." />)
          : <ul className={`fm-items ${view}`} aria-label={title}>
            {view === "rows" && <li className="fm-cols" aria-hidden="true"><span>Name</span><span>Type</span><span>Size</span><span>Modified</span></li>}
            {items.map((i) => <li key={i.key} className="fm-item" data-picked={picked.includes(i.key) || undefined} draggable={!!i.path && !inTrash}
              onDragStart={(e) => e.dataTransfer.setData(DRAG, JSON.stringify(picked.includes(i.key) ? picked : [i.key]))}
              onDragOver={(e) => i.dir && !inTrash && e.preventDefault()} onDrop={(e) => { if (i.dir && !inTrash) dropOn(i.path!, e); }}
              onContextMenu={(e) => { e.preventDefault(); if (!picked.includes(i.key)) setPicked([]); setMenu({ x: e.clientX, y: e.clientY, items: picked.includes(i.key) ? chosen : [i] }); }}>
              <input type="checkbox" className="fm-check" aria-label={`Select ${i.name}`} checked={picked.includes(i.key)} onChange={() => toggle(i.key)} />
              <button type="button" className="fm-open" onClick={(e) => click(i, e)}>
                <span className="fm-thumb">{isPicture(i.mime) && i.size < 8e6 && !i.rec?.deleted_at ? <img src={urlOf(i)} alt="" loading="lazy" draggable={false} /> : <><Icon name={i.dir ? "folder" : "note"} />{!i.dir && <small>{typeOf(i)}</small>}</>}</span>
                <strong title={i.name}>{i.name}</strong>
                <span className="fm-type">{typeOf(i)}</span><span className="fm-size">{i.dir ? "—" : sizeOf(i.size)}</span><span className="fm-date">{dateOf(i.modified)}</span>
              </button>
              <IconButton className="fm-more" icon="more" label={`Actions for ${i.name}`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.right - 220, y: r.bottom + 4, items: [i] }); }} />
            </li>)}
          </ul>}
      </div>
    </div>
    {over && <div className="fm-drop" aria-hidden="true">Drop to upload to {inDrive ? title : "My files"}</div>}
    {!!uploads.length && <aside className="fm-uploads" aria-label="Uploads">
      <header><strong>{uploads.filter((u) => u.percent === 100).length} of {uploads.length} uploaded</strong>
        <button type="button" className="btn" disabled={!uploads.some((u) => u.percent === 100 || u.error)} onClick={() => setUploads((l) => l.filter((u) => u.percent < 100 && !u.error))}>Clear finished</button></header>
      <ul>{uploads.map((u) => <li key={u.id}><span>{u.file.name}</span>
        {u.error ? <><small role="alert">{u.error}</small><button type="button" className="btn" onClick={() => send(u)}>Retry</button></> : <><progress max={100} value={u.percent} /><small>{u.percent}%</small></>}</li>)}</ul>
    </aside>}
    {menu && <Menu x={menu.x} y={menu.y} title={menu.items.length === 1 ? menu.items[0].name : `${menu.items.length} items`} actions={actionsFor(menu.items)} onClose={() => setMenu(null)} />}
    {dialog?.kind === "preview" && <Modal title={dialog.item.name} onClose={() => setDialog(null)}>
      {dialog.item.rec?.description && <p className="muted">{dialog.item.rec.description}</p>}
      <Preview item={dialog.item} />
      <p className="muted">{typeOf(dialog.item)} · {sizeOf(dialog.item.size)} · {dateOf(dialog.item.modified)}</p>
      <div className="dialog-actions">
        {[-1, 1].map((by) => <Button key={by} onClick={() => { const files = items.filter((i) => !i.dir); const n = files.findIndex((i) => i.key === dialog.item.key); setDialog({ kind: "preview", item: files[(n + by + files.length) % files.length] }); }}>{by < 0 ? "Previous" : "Next"}</Button>)}
        <a className="btn primary" href={urlOf(dialog.item, true)}>Download</a>
      </div>
    </Modal>}
    {dialog?.kind === "name" && <Modal title={!dialog.item ? "New folder" : dialog.item.rec ? "Edit details" : "Rename"} onClose={() => setDialog(null)}>
      <form onSubmit={submit}>
        <Field id="fm-name" label="Name" value={dialog.name} required autoFocus onChange={(e) => setDialog({ ...dialog, name: e.target.value })} />
        {dialog.item?.rec && <label className="field"><span>Description</span><textarea className="input" rows={3} value={dialog.description} onChange={(e) => setDialog({ ...dialog, description: e.target.value })} /></label>}
        <div className="dialog-actions"><Button primary type="submit" disabled={!validName(dialog.name.trim())}>Save</Button></div>
      </form>
    </Modal>}
    {dialog?.kind === "move" && <Modal title={`Move ${dialog.items.length === 1 ? dialog.items[0].name : `${dialog.items.length} items`}`} onClose={() => setDialog(null)}>
      <form onSubmit={submit}>
        <ul className="fm-side fm-pick"><Tree path="Drive" label="My files" at={dialog.to} version={version} onPick={(to) => setDialog({ ...dialog, to })} open /></ul>
        <div className="dialog-actions"><Button primary type="submit" disabled={dialog.items.some((i) => dialog.to === i.path || dialog.to.startsWith(`${i.path}/`) || dialog.to === parent(i.path!))}>Move here</Button></div>
      </form>
    </Modal>}
    {dialog?.kind === "publish" && <Modal title="Show on homepage" onClose={() => setDialog(null)}>
      <form onSubmit={submit}>
        <p className="muted">{dialog.rec.name}. Anyone can see and download it once it shows.</p>
        <label className="field"><span>Section</span><select className="input" value={dialog.section} onChange={(e) => setDialog({ ...dialog, section: e.target.value })}>
          <option value="auto">Automatic ({placeOf({ mime: dialog.rec.mime }) === "photos" ? "Photos" : "Files"})</option>
          {isPicture(dialog.rec.mime) && <option value="photos">Photos</option>}<option value="files">Files</option>
        </select></label>
        <Field id="fm-from" label="Show from (leave empty for now)" type="datetime-local" value={dialog.from} onChange={(e) => setDialog({ ...dialog, from: e.target.value })} />
        <p className="muted">Switch sections on or reorder them in <Link href="/admin?tab=homepage">Admin, Homepage, Layout</Link>.</p>
        <div className="dialog-actions">
          {!!dialog.rec.published && <Button onClick={() => { setDialog(null); void each([fromRec(dialog.rec)], () => patch(dialog.rec, { published: false }), "Removed from your homepage"); }}>Remove from homepage</Button>}
          <Button primary type="submit">{dialog.rec.published ? "Save" : "Add to homepage"}</Button>
        </div>
      </form>
    </Modal>}
    {dialog?.kind === "dav" && <Modal title="Open with WebDAV" onClose={() => setDialog(null)}>
      <p className="muted">Add a WebDAV server in your file app with this address and your Koofr email. Use an app password from Koofr.</p>
      {drive.data ? [drive.data.dav.url, drive.data.dav.user].map((v) => <div className="row" key={v}><span className="dav">{v}</span><CopyButton text={v} label="Copy" icon="copy" /></div>) : <p className="muted">Open a folder first to load the address.</p>}
    </Modal>}
  </section>;
}

function Preview({ item }: { item: Item }) {
  const url = urlOf(item);
  if (isPicture(item.mime)) return <img className="fm-preview" src={url} alt={item.name} />;
  if (item.mime.startsWith("audio/")) return <audio className="fm-preview" controls preload="none" src={url} />;
  if (item.mime.startsWith("video/")) return <video className="fm-preview" controls preload="metadata" src={url} />;
  if (item.mime === "application/pdf" || /^text\/(plain|markdown)$/.test(item.mime)) return <a className="preview-link" href={url} target="_blank" rel="noopener">Open preview</a>;
  return <p className="muted">No preview for this type. Download it to open it.</p>;
}
