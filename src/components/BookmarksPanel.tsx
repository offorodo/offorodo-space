"use client";
import { askConfirm } from "./ask";
import { useStored } from "./useStored";
import { readCache } from "@/lib/cache";
import { useRouter } from "next/navigation";
import { saveToReading } from "@/lib/saveToReading";

import { useEffect, useMemo, useRef, useState } from "react";
import { getApi } from "@/lib/api";
import type { Bookmark, BookmarkInput } from "@/lib/api/types";
import "./bookmarks.css";
import "./bookmark-folders.css";
import "./note-views.css";
import { byPlace, folderOf, freeName, group, move, renumber, tagsOf, userTags, withFolder } from "@/lib/bookmarkFolders";
import { FolderCard, FolderDialog } from "./BookmarkFolder";
import { useDragArrange, type Drop } from "./useDragArrange";
import { Button, Field, Notice, Skeleton, Empty } from "./ui";
import { Icon, More } from "./icons";
import { CardImage, SiteIcon } from "./CardImage";
import { toast } from "./toast";
import { Head, Modal, useHomepage, useView, ErrorNote } from "./library";
import { useCreate } from "./Shortcuts";
import { VaultSelect, type VaultStore } from "./VaultSelect";
import { pickVault, readVault, saveVault } from "@/lib/vaultChoice";
import { useAccess } from "./Access";
import { LinkPreview } from "./LinkPreview";

const VAULT_KEY = "bookmarks:vault";

const blank: BookmarkInput = { title: "", url: "", description: "", category: "General", tags: [], visibility: "private" };

function hostOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

/** Picture, title and source. The whole card is the link; everything else sits in one menu. */
function BookmarkCard({ item, leaving, onHome, picking, picked, onPick, onHold, children }: { item: Bookmark; leaving: boolean; onHome: boolean; picking: boolean; picked: boolean; onPick: () => void; onHold: (touch: boolean) => void; children: React.ReactNode }) {
  const press = useRef({ touch: false, held: false });
  const host = hostOf(item.url);
  return <li className={`bm-card${leaving ? " leaving" : ""}`} data-drag={item.id} data-picked={picked || undefined}>
    <a href={item.url} target="_blank" rel="noopener noreferrer" aria-pressed={picking ? picked : undefined} role={picking ? "button" : undefined}
      onPointerDown={(e) => { press.current = { touch: e.pointerType !== "mouse", held: false }; }}
      onContextMenu={(e) => { e.preventDefault(); press.current.held = press.current.touch; onHold(press.current.touch); }}
      onClick={(e) => {
        // The tap that ends a long press has already been handled.
        if (press.current.held) { press.current.held = false; e.preventDefault(); return; }
        if (picking) { e.preventDefault(); onPick(); }
      }}>
      <span className="bm-shot"><CardImage url={item.url} /></span>
      <span className="bm-text">
        <strong>{item.title}</strong>
        <span className="bm-source">
          <SiteIcon url={item.url} />
          <span>{host}</span>
          {onHome && <span className="bm-home" title="On your homepage" role="img" aria-label="On your homepage"><Icon name="home" /></span>}
        </span>
      </span>
    </a>
    {!picking && <More>{children}</More>}
  </li>;
}

export function BookmarksPanel() {
  const router = useRouter();
  const { guest, can } = useAccess();
  const [items, setItems] = useStored<Bookmark[]>("bookmarks", []);
  const [draft, setDraft] = useState<BookmarkInput>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [tags, setTags] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const home = useHomepage("bookmark", setError);

  useEffect(() => {
    const controller = new AbortController();
    getApi().getBookmarks(controller.signal).then(setItems)
      .catch(() => { if (!controller.signal.aborted && !readCache<Bookmark[]>("bookmarks")?.length) setError("Could not load your bookmarks."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [setItems]);

  const [vaultId, setVaultId] = useState("");
  const [moving, setMoving] = useState<Bookmark | null>(null);
  const [cachedVaults, keepVaults] = useStored<{ id: string; name: string }[]>("bookmark-vaults", []);
  useEffect(() => { getApi().getBookmarkVaults().then(keepVaults).catch(() => { /* keep the cached list */ }); }, [keepVaults]);
  const vaults = cachedVaults;
  useEffect(() => { setVaultId((current) => pickVault(vaults, current, guest ? "" : readVault(VAULT_KEY))); }, [vaults, guest]);
  const store: VaultStore = {
    create: (name) => getApi().createBookmarkVault(name),
    rename: (id, name) => getApi().renameBookmarkVault(id, name),
    remove: (id) => getApi().deleteBookmarkVault(id),
    keep: async () => {},
    deleteNote: "Its bookmarks move to your oldest remaining vault.",
    refused: "You cannot delete your only vault.",
  };
  // The oldest vault, whatever order the list arrives in, so a new vault never takes them over.
  const homeVault = [...vaults].sort((a, b) => ((a as { created_at?: string }).created_at ?? "").localeCompare((b as { created_at?: string }).created_at ?? ""))[0]?.id ?? "";
  const vaultOf = (x: Bookmark) => pickVault(vaults, x.vault_id ?? "", homeVault);
  const inVault = (x: Bookmark) => !vaultId || vaultOf(x) === vaultId;
  function openVault(id: string) { setVaultId(id); setOpenName(null); if (!guest) saveVault(id, VAULT_KEY); }
  async function moveTo(item: Bookmark, target: { id: string; name: string }) {
    setMoving(null); setError("");
    try {
      // The folder belongs to the old vault.
      const saved = await getApi().updateBookmark(item.id, { vault_id: target.id, tags: userTags(tagsOf(item)) });
      setItems((current) => current.map((x) => x.id === saved.id ? saved : x));
      toast(`Moved to ${target.name}`);
    } catch { setError("Could not move this bookmark. Check your connection and try again."); }
  }
  // Right click, a long press or "Select" starts picking; taps then add and remove.
  const [picked, setPicked] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const picking = picked.length > 0;
  useEffect(() => { if (!picking) setChoosing(false); }, [picking]);
  useEffect(() => { setPicked([]); }, [vaultId]);
  useEffect(() => {
    if (!picking) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".dialog.fold")) setPicked([]); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [picking]);
  function hold(...ids: string[]) {
    if (guest) return;
    setPicked((old) => [...old, ...ids.filter((id) => !old.includes(id))]);
  }
  /** A folder is selected whole, or cleared if it already is. */
  const toggleFolder = (ids: string[]) => setPicked((old) => ids.every((id) => old.includes(id))
    ? old.filter((id) => !ids.includes(id)) : [...old, ...ids.filter((id) => !old.includes(id))]);
  const togglePick = (id: string) => setPicked((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]);
  async function removePicked() {
    const ids = picked;
    if (!(await askConfirm(`Delete ${ids.length} bookmark${ids.length === 1 ? "" : "s"}?`, { ok: "Delete", danger: true }))) return;
    setError(""); setPicked([]);
    const gone: string[] = [];
    for (const id of ids) { try { await getApi().deleteBookmark(id); gone.push(id); } catch { /* reported below */ } }
    setItems((current) => current.filter((x) => !gone.includes(x.id)));
    if (gone.length < ids.length) setError(`Could not delete ${ids.length - gone.length} of the bookmarks.`);
  }
  async function movePicked(target: { id: string; name: string }) {
    const chosen = items.filter((x) => picked.includes(x.id));
    // A folder picked whole stays a folder in the new vault.
    const here = items.filter(inVault);
    const whole = (folder: string) => here.every((x) => folderOf(x) !== folder || picked.includes(x.id));
    setError(""); setPicked([]);
    let failed = 0;
    for (const item of chosen) {
      try {
        const folder = folderOf(item);
        const tags = withFolder(tagsOf(item), folder !== null && whole(folder) ? folder : null);
        const saved = await getApi().updateBookmark(item.id, { vault_id: target.id, tags });
        setItems((current) => current.map((x) => x.id === saved.id ? saved : x));
      } catch { failed++; }
    }
    if (failed) setError(`Could not move ${failed} of the bookmarks.`);
    else toast(`Moved to ${target.name}`);
  }
  const ordered = useMemo(() => items.filter(inVault).sort(byPlace), [items, vaults, vaultId]);
  const look = useView("BookmarksPanel", ordered, x => [x.title, x.url, x.category, x.description, x.tags_json].join(" "),
    vaults.length > 0 && <VaultSelect vaults={vaults} vaultId={vaultId} guest={guest} store={store} onList={keepVaults} onSelect={openVault} />);
  const [leaving, setLeaving] = useState("");
  const [cat, setCat] = useState("");
  const cats = [...new Set(ordered.map((x) => x.category))];
  const active = cats.includes(cat) ? cat : "";
  const shown = active ? look.shown.filter((x) => x.category === active) : look.shown;
  // Folders show in the normal view. Search and other sort orders list every match on its own.
  const grouped = look.sort === "default" && !look.query.trim();
  // A category shows every folder that holds one of its bookmarks, with all of that folder's contents.
  const entries = grouped
    ? group(look.shown).filter((e) => !active || e.items.some((x) => x.category === active))
    : shown.map((x) => ({ key: x.id, folder: null, items: [x] }));
  const names = group(ordered).flatMap((e) => e.folder === null ? [] : [e.folder]);
  const [openName, setOpenName] = useState<string | null>(null);
  const opened = openName === null ? null : group(ordered).find((e) => e.folder === openName) ?? null;
  // A folder whose last bookmark was deleted is closed, so a later one of the same name does not pop open.
  useEffect(() => { if (openName !== null && !opened) setOpenName(null); }, [openName, opened]);

  // The newest saved state, so quick successive drags build on each other; writes go one at a time.
  const latest = useRef(items);
  latest.current = items;
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  /** Applies new folders and positions at once, then saves only the bookmarks that changed. */
  function arrange(sequence: Bookmark[], folders: Map<string, string | null>, done?: string) {
    const places = renumber(sequence);
    const changes = new Map<string, { tags?: string[]; sort_order?: number }>();
    for (const item of sequence) {
      const change: { tags?: string[]; sort_order?: number } = {};
      if (folders.has(item.id) && folders.get(item.id) !== folderOf(item)) change.tags = withFolder(tagsOf(item), folders.get(item.id)!);
      if (places.has(item.id)) change.sort_order = places.get(item.id);
      if (change.tags || change.sort_order !== undefined) changes.set(item.id, change);
    }
    if (!changes.size) return;
    const next = latest.current.map((item) => {
      const change = changes.get(item.id);
      return change ? { ...item, sort_order: change.sort_order ?? item.sort_order, tags_json: change.tags ? JSON.stringify(change.tags) : item.tags_json } : item;
    });
    latest.current = next;
    setItems(next);
    queue.current = queue.current.then(async () => {
      try {
        // PATCH keeps the fields that are left out.
        for (const [id, change] of changes) await getApi().updateBookmark(id, change);
        if (done) toast(done);
      } catch {
        setError("Could not save that change. Check your connection and try again.");
        const saved = await getApi().getBookmarks().catch(() => null);
        if (saved) { latest.current = saved; setItems(saved); }
      }
    });
  }
  const flat = () => group(latest.current.filter(inVault).sort(byPlace)).flatMap((e) => e.items);
  const blockOf = (key: string) => {
    const all = flat();
    return key.startsWith("folder:") ? all.filter((x) => folderOf(x) === key.slice(7)) : all.filter((x) => x.id === key);
  };
  function dropped(drop: Drop) {
    const all = flat(), byId = new Map(all.map((x) => [x.id, x]));
    const moving = blockOf(drop.from).map((x) => x.id);
    if (!moving.length) return;
    const sequence = (ids: string[]) => ids.map((id) => byId.get(id)!);
    if (drop.place === "out") return takeOut(byId.get(drop.from)!);
    const target = blockOf(drop.to);
    if (!target.length) return;
    const ids = target.map((x) => x.id);
    if (drop.place !== "into") return arrange(sequence(move(all.map((x) => x.id), moving, ids, drop.place === "after")), new Map());
    const into = folderOf(target[0]!);
    const name = into ?? freeName("New folder", names);
    const folders = new Map<string, string | null>([...ids, ...moving].map((id) => [id, name]));
    arrange(sequence(move(all.map((x) => x.id), moving, ids, true)), folders, into ? `Added to ${name}` : "Folder created");
    if (!into) setOpenName(name);
  }
  /** Out of its folder, to just after it. */
  function takeOut(item: Bookmark) {
    const all = flat(), folder = folderOf(item);
    const rest = all.filter((x) => x.id !== item.id && folderOf(x) === folder).map((x) => x.id);
    const byId = new Map(all.map((x) => [x.id, x]));
    const ids = rest.length ? move(all.map((x) => x.id), [item.id], rest, true) : all.map((x) => x.id);
    arrange(ids.map((id) => byId.get(id)!), new Map([[item.id, null]]), "Removed from folder");
    if (!rest.length) setOpenName(null);
  }
  function rename(from: string, wanted: string) {
    const name = freeName(wanted, names.filter((n) => n !== from));
    const all = flat();
    arrange(all, new Map(all.filter((x) => folderOf(x) === from).map((x) => [x.id, name])));
    setOpenName((open) => open === from ? name : open);
  }
  useDragArrange(!guest && grouped && !picking, dropped, (key) => {
    if (!key.startsWith("folder:")) return hold(key);
    hold(...blockOf(key).map((x) => x.id));
  });

  const card = (item: Bookmark) => <BookmarkCard key={item.id} item={item} leaving={leaving === item.id} onHome={!guest && home.has(item.id)}
        picking={picking} picked={picked.includes(item.id)} onPick={() => togglePick(item.id)}
        // While cards can be dragged, a finger's long press is the drag's to handle.
        onHold={(touch) => { if (!(touch && grouped && !picking)) hold(item.id); }}>
        {!guest && <button type="button" onClick={() => hold(item.id)}><Icon name="check" />Select</button>}
        {!guest && <button type="button" onClick={() => { setOpenName(null); edit(item); }}><Icon name="edit" />Edit</button>}
        <button type="button" onClick={() => void copy(item.url)}><Icon name="copy" />Copy link</button>
        {!guest && <button type="button" onClick={() => void publish(item)}><Icon name={home.has(item.id) ? "homeOff" : "home"} />{home.has(item.id) ? "Remove from homepage" : "Add to homepage"}</button>}
        {!guest && vaults.length > 0 && <button type="button" onClick={() => { setOpenName(null); setMoving(item); }}><Icon name="folderOut" />Move to vault</button>}
        {can("reading") && <button type="button" onClick={() => void toReading(item)}><Icon name="book" />Save to Reading</button>}
        {!guest && folderOf(item) !== null && <button type="button" onClick={() => takeOut(item)}><Icon name="folderOut" />Remove from folder</button>}
        {!guest && <button type="button" className="danger" disabled={busy} onClick={() => void remove(item)}><Icon name="trash" />Delete</button>}
      </BookmarkCard>;
  function reset() { setDraft(blank); setTags(""); setEditing(null); setAdding(false); }
  function edit(item: Bookmark) {
    setEditing(item.id);
    setDraft({ title:item.title,url:item.url,description:item.description,category:item.category,visibility:item.visibility,tags:userTags(tagsOf(item)) });
    setTags(userTags(tagsOf(item)).join(", "));
    setError("");
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const input: BookmarkInput = { ...draft, title:draft.title.trim(), url:draft.url.trim(), tags:tags.split(",").map(x=>x.trim()).filter(Boolean) };
    const current = items.find((x) => x.id === editing);
    input.tags = withFolder(input.tags!, current ? folderOf(current) : null);
    try {
      const saved = editing ? await getApi().updateBookmark(editing,input) : await getApi().createBookmark({ ...input, vault_id: vaultId || undefined });
      setItems(current => editing ? current.map(item=>item.id===saved.id?saved:item) : [saved,...current]);
      reset();
    } catch { setError("Could not save this bookmark. Check that its URL starts with http:// or https://."); }
    finally { setBusy(false); }
  }
  async function toReading(item: Bookmark) {
    setError("");
    try { router.push(`/read/${await saveToReading(item.url, item.title)}`); }
    catch { setError("Could not save this to Reading."); }
  }
  async function remove(item: Bookmark) {
    setBusy(true); setError("");
    try { await getApi().deleteBookmark(item.id); setLeaving(item.id); await new Promise((done) => setTimeout(done, 320)); setItems(current=>current.filter(x=>x.id!==item.id)); if(editing===item.id) reset(); }
    catch { setError("Could not remove this bookmark."); }
    finally { setBusy(false); setLeaving(""); }
  }
  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); toast("Link copied"); }
    catch { toast("Copy failed"); }
  }
  async function publish(item: Bookmark) {
    if (!home.has(item.id) && item.visibility !== "public") {
      if (!(await askConfirm(`Make “${item.title}” public?`, { message: "It will show on your homepage.", ok: "Make public" }))) return;
      try {
        const saved = await getApi().updateBookmark(item.id, { title: item.title, url: item.url, description: item.description, category: item.category, tags: JSON.parse(item.tags_json || "[]") as string[], visibility: "public" });
        setItems(current => current.map(x => x.id === saved.id ? saved : x));
      } catch { setError("Could not make this public."); return; }
    }
    await home.toggle(item.id, items.filter((x) => x.visibility === "public").map((x) => x.id));
  }
  useCreate("bookmark", () => { reset(); setAdding(true); }, !loading);
  if (loading && !items.length) return <><h1>Bookmarks</h1><Skeleton lines={5}/></>;
  const pickBar = (all: string[]) => <div className="pick-bar" role="toolbar" aria-label="Selected bookmarks">
    <button type="button" onClick={() => setPicked([])}>Cancel</button>
    <strong role="status">{picked.length} <span className="pick-word">selected</span></strong>
    <button type="button" onClick={() => hold(...all)}>Select all</button>
    <button type="button" aria-label="Move" aria-expanded={choosing} onClick={() => setChoosing((open) => !open)}><Icon name="folderOut" /> <span className="pick-label">Move</span></button>
    <button type="button" aria-label="Delete" className="danger" onClick={() => void removePicked()}><Icon name="trash" /> <span className="pick-label">Delete</span></button>
    {choosing && <div className="move-menu" role="group" aria-label="Move to vault">
      {vaults.filter((v) => v.id !== vaultId).map((v) => <button type="button" key={v.id} onClick={() => void movePicked(v)}>{v.name}</button>)}
      {vaults.length < 2 && <p className="muted">Create another vault first.</p>}
    </div>}
  </div>;
  return <section className={picking ? "bm picking" : "bm"}>
    <Head title="Bookmarks" onAdd={() => { reset(); setAdding(true); }} />
    {error && <ErrorNote text={error} />}
    {picking ? pickBar(entries.flatMap((e) => e.items.map((x) => x.id))) : look.toolbar}
    {cats.length > 1 && <div className="bm-chips" role="group" aria-label="Category">
      {["", ...cats].map((c) => <button type="button" key={c} aria-pressed={active === c} onClick={() => setCat(c)}>{c || "All"}</button>)}
    </div>}
    {look.none && <p className="muted">Nothing matches your search.</p>}
    <ul className={`bm-items ${look.view}`}>
      {entries.map((e) => e.folder === null ? card(e.items[0]!) : <FolderCard key={e.key} name={e.folder} items={e.items} picking={picking} chosen={e.items.filter((x) => picked.includes(x.id)).length}
        onOpen={() => setOpenName(e.folder)} onPick={guest ? undefined : () => toggleFolder(e.items.map((x) => x.id))} />)}
    </ul>
    {!ordered.length && !error && <Empty title="No bookmarks yet" hint="Keep the links you want to come back to." action="Add a bookmark" onAction={() => { reset(); setAdding(true); }} />}
    {opened && <FolderDialog key="folder" name={opened.folder!} readOnly={guest} onRename={(next) => rename(opened.folder!, next)} onClose={() => setOpenName(null)}>
      {picking && pickBar(opened.items.map((x) => x.id))}
      <ul className="bm-items tiles" data-folder-view>{opened.items.map(card)}</ul>
    </FolderDialog>}
    {moving && <Modal title="Move to vault" onClose={() => setMoving(null)}>
      <div className="dialog-actions">
        {vaults.filter((v) => v.id !== vaultOf(moving)).map((v) => <Button key={v.id} onClick={() => void moveTo(moving, v)}>{v.name}</Button>)}
        {vaults.length < 2 && <p className="muted">Create another vault first.</p>}
      </div>
    </Modal>}
    {(adding || editing) && <Modal title={editing ? "Edit bookmark" : "New bookmark"} onClose={reset}>
      <form onSubmit={save}>{error && <Notice>{error}</Notice>}
      
      <Field id="bookmark-url" label="Link" type="url" value={draft.url ?? ""} onChange={(e) => setDraft({ ...draft, url: e.target.value })} required autoFocus placeholder="Paste a link" />
      <LinkPreview url={draft.url ?? ""} onMeta={(m, old) => setDraft((d) => ({ ...d,
        title: !d.title || d.title === old?.title ? m.title : d.title,
        description: !d.description || d.description === old?.description ? m.description : d.description,
      }))} />
      <Field id="bookmark-title" label="Name" value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required maxLength={160} />
      <details><summary>More options</summary>
      <Field id="bookmark-category" label="Category" value={draft.category ?? ""} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
      <Field id="bookmark-tags" label="Tags (comma separated)" value={tags} onChange={(e) => setTags(e.target.value)} />
      <label className="field"><span>Description</span><textarea className="input" rows={3} maxLength={2000} value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
      {!guest && <label className="field"><span>Visibility</span><select className="input" value={draft.visibility ?? "private"} onChange={(e) => setDraft({ ...draft, visibility: e.target.value as BookmarkInput["visibility"] })}><option value="private">Private</option><option value="unlisted">Unlisted</option><option value="public">Public</option></select></label>}
      </details>
      <div className="dialog-actions"><Button primary type="submit" disabled={busy || !draft.title?.trim() || !draft.url?.trim()}>{busy ? "Saving…" : editing ? "Save changes" : "Save bookmark"}</Button></div>
    </form>
    </Modal>}
  </section>;
}
