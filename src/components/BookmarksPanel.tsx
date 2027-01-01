"use client";
import { useStored } from "./useStored";
import { useRouter } from "next/navigation";
import { saveToReading } from "@/lib/saveToReading";

import { useEffect, useMemo, useState } from "react";
import { getApi } from "@/lib/api";
import type { Bookmark, BookmarkInput } from "@/lib/api/types";
import "./overview.css";
import "./bookmarks.css";
import { Button, Field, Notice, Skeleton, Empty } from "./ui";
import { Icon, IconButton, More } from "./icons";
import { Head, Modal, Card, useHomepage, useView, ErrorNote, CopyButton } from "./library";
import { useCreate } from "./Shortcuts";
import { useAccess } from "./Access";
import { LinkPreview } from "./LinkPreview";

const blank: BookmarkInput = { title: "", url: "", description: "", category: "General", tags: [], visibility: "private" };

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
      .catch(() => { if (!controller.signal.aborted) setError("Could not load your bookmarks."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [setItems]);

  const ordered = useMemo(() => [...items].sort((a,b) => a.category.localeCompare(b.category) || b.updated_at.localeCompare(a.updated_at)), [items]);
  const look = useView("BookmarksPanel", ordered, x => [x.title, x.url, x.category, x.description, x.tags_json].join(" "));
  const [leaving, setLeaving] = useState("");
  const [cat, setCat] = useState("");
  const cats = [...new Set(ordered.map((x) => x.category))];
  const active = cats.includes(cat) ? cat : "";
  const shown = active ? look.shown.filter((x) => x.category === active) : look.shown;
  function reset() { setDraft(blank); setTags(""); setEditing(null); setAdding(false); }
  function edit(item: Bookmark) {
    setEditing(item.id);
    setDraft({ title:item.title,url:item.url,description:item.description,category:item.category,visibility:item.visibility,tags:JSON.parse(item.tags_json || "[]") as string[] });
    setTags((JSON.parse(item.tags_json || "[]") as string[]).join(", "));
    setError("");
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const input: BookmarkInput = { ...draft, title:draft.title.trim(), url:draft.url.trim(), tags:tags.split(",").map(x=>x.trim()).filter(Boolean) };
    try {
      const saved = editing ? await getApi().updateBookmark(editing,input) : await getApi().createBookmark(input);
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
  return <section className={guest ? "bm" : "bm owner"}>
    <Head title="Bookmarks" onAdd={() => { reset(); setAdding(true); }} />
    {error && <ErrorNote text={error} />}
    {look.toolbar}
    {cats.length > 1 && <div className="bm-chips" role="group" aria-label="Category">
      {["", ...cats].map((c) => <button type="button" key={c} aria-pressed={active === c} onClick={() => setCat(c)}>{c || "All"}</button>)}
    </div>}
    {look.none && <p className="muted">Nothing matches your search.</p>}
    <ul className={`tiles ${look.view}`}>
      {shown.map(item => <Card key={item.id} leaving={leaving === item.id} url={item.url} title={item.title} sub={item.description || new URL(item.url).hostname}>
        {!guest && <IconButton icon="edit" label="Edit" onClick={() => edit(item)} />}
        <CopyButton text={item.url} label="Copy link" icon="copy" />
        {!guest && <IconButton icon={home.has(item.id) ? "homeOff" : "home"} label={home.has(item.id) ? "Remove from homepage" : "Add to homepage"} aria-pressed={home.has(item.id)} onClick={() => void publish(item)} />}
        {(!guest || can("reading")) && <More>
          {!guest && <>
            <button type="button" className="m-only" onClick={() => edit(item)}><Icon name="edit" />Edit</button>
            <button type="button" className="m-only" onClick={() => void navigator.clipboard.writeText(item.url)}><Icon name="copy" />Copy link</button>
            <button type="button" className="m-only" onClick={() => void publish(item)}><Icon name={home.has(item.id) ? "homeOff" : "home"} />{home.has(item.id) ? "Remove from homepage" : "Add to homepage"}</button>
          </>}
          {can("reading") && <button type="button" onClick={() => void toReading(item)}>Save to Reading</button>}
          {!guest && <button type="button" className="danger" disabled={busy} onClick={() => void remove(item)}>Delete</button>}
        </More>}
      </Card>)}
    </ul>
    {!ordered.length && !error && <Empty title="No bookmarks yet" hint="Keep the links you want to come back to." action="Add a bookmark" onAction={() => { reset(); setAdding(true); }} />}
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
