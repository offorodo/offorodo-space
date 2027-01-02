"use client";
import { useStored } from "./useStored";
import { readCache } from "@/lib/cache";
import { useRouter } from "next/navigation";
import { saveToReading } from "@/lib/saveToReading";

import { useEffect, useMemo, useRef, useState } from "react";
import { getApi } from "@/lib/api";
import type { Bookmark, BookmarkInput } from "@/lib/api/types";
import "./bookmarks.css";
import "./note-views.css";
import "./bookmark-folders.css";
import { byPlace, folderOf, freeName, group, move, renumber, tagsOf, userTags, withFolder } from "@/lib/bookmarkFolders";
import { FolderCard, FolderDialog } from "./BookmarkFolder";
import { useDragArrange, type Drop } from "./useDragArrange";
import { Button, Field, Notice, Skeleton, Empty } from "./ui";
import { Icon, More } from "./icons";
import { Shot } from "./Shot";
import { toast } from "./toast";
import { Head, Modal, thumbnail, useHomepage, useView, ErrorNote } from "./library";
import { useCreate } from "./Shortcuts";
import { pickVault, readVault, saveVault } from "@/lib/vaultChoice";
import { offlineStore } from "@/lib/offline/store";
import { useAccess } from "./Access";
import { LinkPreview } from "./LinkPreview";

const VAULT_KEY = "bookmarks:vault";

const blank: BookmarkInput = { title: "", url: "", description: "", category: "General", tags: [], visibility: "private" };

function parts(url: string) {
  try {
    const u = new URL(url);
    return { host: u.hostname.replace(/^www\./, ""), icon: /^https?:$/.test(u.protocol) ? `${u.origin}/favicon.ico` : "" };
  } catch { return { host: url, icon: "" }; }
}

/** Preview, title and source. The whole card is the link; everything else sits in one menu. */
function BookmarkCard({ item, leaving, onHome, children }: { item: Bookmark; leaving: boolean; onHome: boolean; children: React.ReactNode }) {
  const [image, setImage] = useState("");
  const [noIcon, setNoIcon] = useState(false);
  useEffect(() => {
    let live = true;
    setImage(""); setNoIcon(false);
    void thumbnail(item.url).then((found) => { if (live) setImage(found.image ?? ""); });
    return () => { live = false; };
  }, [item.url]);
  const { host, icon } = parts(item.url);
  const letter = <b aria-hidden="true">{(host.charAt(0) || "?").toUpperCase()}</b>;
  return <li className={`bm-card${leaving ? " leaving" : ""}`} data-drag={item.id}>
    <a href={item.url} target="_blank" rel="noopener noreferrer">
      <span className="bm-shot"><Shot url={item.url} image={image} fallback={letter} /></span>
      <span className="bm-text">
        <strong>{item.title}</strong>
        <span className="bm-source">
          {icon && !noIcon ? <img src={icon} alt="" width={16} height={16} loading="lazy" referrerPolicy="no-referrer" onError={() => setNoIcon(true)} /> : <Icon name="globe" />}
          <span>{host}</span>
          {onHome && <span className="bm-home" title="On your homepage" role="img" aria-label="On your homepage"><Icon name="home" /></span>}
        </span>
      </span>
    </a>
    <More>{children}</More>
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

  const [vaults, setVaults] = useState<{ id: string; name: string }[]>([]);
  const [vaultId, setVaultId] = useState("");
  const [newVault, setNewVault] = useState(false);
  const [vaultName, setVaultName] = useState("");
  const [moving, setMoving] = useState<Bookmark | null>(null);
  useEffect(() => {
    const choose = (list: { id: string; name: string }[]) => { setVaults(list); setVaultId((current) => pickVault(list, current, guest ? "" : readVault(VAULT_KEY))); };
    void (async () => {
      if (!guest) { const cached = await offlineStore.getVaults().catch(() => []); if (cached.length) choose(cached); }
      try { const fresh = await getApi().getVaults(); if (!guest) await offlineStore.putVaults(fresh); choose(fresh); }
      catch { /* keep the cached list; without one, every bookmark is shown */ }
    })();
  }, [guest]);
  /** A bookmark with no vault, or a vault that is gone, belongs to the first one. */
  // The oldest vault, whatever order the list arrives in, so a new vault never takes them over.
  const homeVault = [...vaults].sort((a, b) => ((a as { created_at?: string }).created_at ?? "").localeCompare((b as { created_at?: string }).created_at ?? ""))[0]?.id ?? "";
  const vaultOf = (x: Bookmark) => pickVault(vaults, x.vault_id ?? "", homeVault);
  const inVault = (x: Bookmark) => !vaultId || vaultOf(x) === vaultId;
  function openVault(id: string) { setVaultId(id); setOpenName(null); if (!guest) saveVault(id, VAULT_KEY); }
  async function createVault() {
    setBusy(true); setError("");
    try {
      const vault = await getApi().createVault(vaultName.trim());
      if (!guest) await offlineStore.putVaults([...vaults, vault]);
      setVaults((old) => [...old, vault]); openVault(vault.id); setNewVault(false); setVaultName("");
    } catch { setError("Could not create the vault. Check the name and try again."); }
    finally { setBusy(false); }
  }
  async function moveTo(item: Bookmark, target: { id: string; name: string }) {
    setMoving(null); setError("");
    try {
      // The folder belongs to the old vault.
      const saved = await getApi().updateBookmark(item.id, { vault_id: target.id, tags: userTags(tagsOf(item)) });
      setItems((current) => current.map((x) => x.id === saved.id ? saved : x));
      toast(`Moved to ${target.name}`);
    } catch { setError("Could not move this bookmark. Check your connection and try again."); }
  }
  const ordered = useMemo(() => items.filter(inVault).sort(byPlace), [items, vaults, vaultId]);
  const look = useView("BookmarksPanel", ordered, x => [x.title, x.url, x.category, x.description, x.tags_json].join(" "));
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
  useDragArrange(!guest && grouped, dropped);

  const card = (item: Bookmark) => <BookmarkCard key={item.id} item={item} leaving={leaving === item.id} onHome={!guest && home.has(item.id)}>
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
      if (!window.confirm(`Make “${item.title}” public and show it on your homepage?`)) return;
      try {
        const saved = await getApi().updateBookmark(item.id, { title: item.title, url: item.url, description: item.description, category: item.category, tags: JSON.parse(item.tags_json || "[]") as string[], visibility: "public" });
        setItems(current => current.map(x => x.id === saved.id ? saved : x));
      } catch { setError("Could not make this public."); return; }
    }
    await home.toggle(item.id, items.filter((x) => x.visibility === "public").map((x) => x.id));
  }
  useCreate("bookmark", () => { reset(); setAdding(true); }, !loading);
  if (loading && !items.length) return <><h1>Bookmarks</h1><Skeleton lines={5}/></>;
  return <section className="bm">
    <Head title="Bookmarks" onAdd={() => { reset(); setAdding(true); }} />
    {error && <ErrorNote text={error} />}
    {vaults.length > 0 && <div className="notes-bar">
      <select aria-label="Vault" value={newVault ? "+" : vaultId} onChange={(e) => { setNewVault(e.target.value === "+"); if (e.target.value !== "+") openVault(e.target.value); }}>
        {vaults.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        <option value="+">New vault…</option>
      </select>
    </div>}
    {newVault && <div className="dialog-actions">
      <Field id="new-vault" label="Vault name" value={vaultName} onChange={(e) => setVaultName(e.target.value)} />
      <Button disabled={busy || !vaultName.trim()} onClick={createVault}>Create vault</Button>
    </div>}
    {look.toolbar}
    {cats.length > 1 && <div className="bm-chips" role="group" aria-label="Category">
      {["", ...cats].map((c) => <button type="button" key={c} aria-pressed={active === c} onClick={() => setCat(c)}>{c || "All"}</button>)}
    </div>}
    {look.none && <p className="muted">Nothing matches your search.</p>}
    <ul className={`bm-items ${look.view}`}>
      {entries.map((e) => e.folder === null ? card(e.items[0]!) : <FolderCard key={e.key} name={e.folder} items={e.items} onOpen={() => setOpenName(e.folder)} />)}
    </ul>
    {!ordered.length && !error && <Empty title="No bookmarks yet" hint="Keep the links you want to come back to." action="Add a bookmark" onAction={() => { reset(); setAdding(true); }} />}
    {opened && <FolderDialog key="folder" name={opened.folder!} readOnly={guest} onRename={(next) => rename(opened.folder!, next)} onClose={() => setOpenName(null)}>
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
