"use client";

import { useEffect, useMemo, useState } from "react";
import { getApi } from "@/lib/api";
import type { Bookmark, BookmarkInput } from "@/lib/api/types";
import { Button, Field, Notice, Skeleton } from "./ui";

const blank: BookmarkInput = { title: "", url: "", description: "", category: "General", tags: [], visibility: "private" };

export function BookmarksPanel() {
  const [items, setItems] = useState<Bookmark[]>([]);
  const [draft, setDraft] = useState<BookmarkInput>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [tags, setTags] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getApi().getBookmarks(controller.signal).then(setItems)
      .catch(() => { if (!controller.signal.aborted) setError("Could not load your bookmarks."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const ordered = useMemo(() => [...items].sort((a,b) => a.category.localeCompare(b.category) || b.updated_at.localeCompare(a.updated_at)), [items]);
  function reset() { setDraft(blank); setTags(""); setEditing(null); }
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
  async function remove(item: Bookmark) {
    if (!window.confirm(`Move “${item.title}” to the trash?`)) return;
    setBusy(true); setError("");
    try { await getApi().deleteBookmark(item.id); setItems(current=>current.filter(x=>x.id!==item.id)); if(editing===item.id) reset(); }
    catch { setError("Could not remove this bookmark."); }
    finally { setBusy(false); }
  }
  async function copy(value:string) {
    try { await navigator.clipboard.writeText(value); }
    catch { setError("Clipboard access is unavailable in this browser."); }
  }
  if (loading) return <><h1>Bookmarks</h1><Skeleton lines={5}/></>;
  return <section className="projects-page">
    <h1>Bookmarks</h1>
    <p className="muted">A private library of useful places on the web. Nothing is published unless you choose it.</p>
    {error && <div role="alert"><Notice>{error}</Notice></div>}
    <form className="card" onSubmit={save} style={{maxWidth:760,margin:"20px 0 28px"}}>
      <h2>{editing ? "Edit bookmark" : "Save a link"}</h2>
      <Field id="bookmark-title" label="Title" value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} required maxLength={200}/>
      <Field id="bookmark-url" label="Website URL" type="url" value={draft.url} onChange={e=>setDraft({...draft,url:e.target.value})} required placeholder="https://example.com"/>
      <Field id="bookmark-category" label="Category" value={draft.category ?? "General"} onChange={e=>setDraft({...draft,category:e.target.value})}/>
      <Field id="bookmark-tags" label="Tags (comma separated)" value={tags} onChange={e=>setTags(e.target.value)}/>
      <label className="field"><span>Description</span><textarea className="input" rows={2} maxLength={2000} value={draft.description ?? ""} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
      <label className="field"><span>Visibility</span><select className="input" value={draft.visibility ?? "private"} onChange={e=>setDraft({...draft,visibility:e.target.value as BookmarkInput["visibility"]})}><option value="private">Private — only me</option><option value="unlisted">Unlisted</option><option value="public">Public — eligible for publishing</option></select></label>
      <div style={{display:"flex",gap:8,marginTop:14}}><Button primary type="submit" disabled={busy || !draft.title.trim() || !draft.url.trim()}>{busy?"Saving…":editing?"Save changes":"Save bookmark"}</Button>{editing && <Button type="button" onClick={reset}>Cancel</Button>}</div>
    </form>
    <div className="project-grid">
      {ordered.map(item=><article className="project-card" key={item.id}>
        <div className="project-info"><div><span className="project-kicker">{item.category}</span><h2>{item.title}</h2></div><span className="project-open">↗</span></div>
        <p className="muted">{item.description || item.url}</p>
        <p className="muted" style={{fontSize:12}}>{item.visibility} · {new URL(item.url).hostname}{item.tags_json!=="[]" ? " · "+(JSON.parse(item.tags_json) as string[]).join(", ") : ""}</p>
        <div style={{display:"flex",flexWrap:"wrap",gap:8}}><Button onClick={()=>window.open(item.url,"_blank","noopener,noreferrer")}>Open</Button><Button onClick={()=>void copy(item.url)}>Copy link</Button><Button onClick={()=>edit(item)}>Edit</Button><Button disabled={busy} onClick={()=>void remove(item)}>Delete</Button></div>
      </article>)}
    </div>
    {!ordered.length && <p className="muted">Your bookmark library is empty. Save a link above to get started.</p>}
  </section>;
}
