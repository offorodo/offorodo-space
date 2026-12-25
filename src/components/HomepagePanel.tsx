"use client";

import { MAX_SECTIONS } from "@/lib/homeNotes";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getApi, type HomepageConfig, type Project, type Bookmark, type Collection } from "@/lib/api";
import { Notice, Skeleton } from "./ui";
import { MoreSections } from "./MoreSections";
import { toast } from "./toast";
import { kindOf, splitBody, joinBody, DEFAULT_SECTIONS, blockOrder, blockLabel } from "@/lib/sections";

const defaults: HomepageConfig = {
  title: "A place for things worth keeping",
  description: "Projects, notes, photographs and ideas, gathered with care.",
  show_projects: true,
  show_bookmarks: false,
  show_collections: false,
  selected_project_ids: [],
  selected_bookmark_ids: [],
  selected_collection_ids: [],
};

type Kind = "project" | "bookmark" | "collection";
type Entry = "post" | "note";
const labels: Record<Kind,string> = { project:"Projects", bookmark:"Links", collection:"Collections" };

export function HomepagePanel() {
  const [config,setConfig] = useState<HomepageConfig>(defaults);
  const [projects,setProjects] = useState<Project[]>([]);
  const [bookmarks,setBookmarks] = useState<Bookmark[]>([]);
  const [collections,setCollections] = useState<Collection[]>([]);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [hasDraft,setHasDraft] = useState(false);
  const [preview,setPreview] = useState(false);
  const [tab,setTab] = useState<"intro"|"more"|"layout"|"elsewhere"|Kind|Entry>("intro");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getApi().getHomepageConfig(controller.signal),
      getApi().getProjects(controller.signal),
      getApi().getBookmarks(controller.signal),
      getApi().getCollections(controller.signal),
    ]).then(([settings,p,b,c]) => {
      const { draft, ...live } = settings;
      const shown = draft ?? live;
      setHasDraft(Boolean(draft));
      setConfig({...defaults,...shown,
        sections:shown.sections ?? DEFAULT_SECTIONS,
        selected_project_ids:shown.selected_project_ids ?? [],
        selected_bookmark_ids:shown.selected_bookmark_ids ?? [],
        selected_collection_ids:shown.selected_collection_ids ?? [],
      });
      setProjects(p); setBookmarks(b); setCollections(c);
    }).catch(() => { if (!controller.signal.aborted) setError("Could not load homepage settings and library items."); })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const lists = useMemo(() => ({project:projects,bookmark:bookmarks,collection:collections}),[projects,bookmarks,collections]);
  function selected(kind:Kind) {
    return kind==="project" ? config.selected_project_ids : kind==="bookmark" ? config.selected_bookmark_ids : config.selected_collection_ids;
  }
  function setSelected(kind:Kind,ids:string[]) {
    const key = kind==="project" ? "selected_project_ids" : kind==="bookmark" ? "selected_bookmark_ids" : "selected_collection_ids";
    setConfig(current=>({...current,[key]:ids}));
  }
  function toggle(kind:Kind,id:string) {
    const current=selected(kind);
    setSelected(kind,current.includes(id)?current.filter(value=>value!==id):[...current,id]);
  }
  function move(kind:Kind,index:number,direction:-1|1) {
    const ids=[...selected(kind)], next=index+direction;
    if(next<0 || next>=ids.length) return;
    [ids[index],ids[next]]=[ids[next],ids[index]];
    setSelected(kind,ids);
  }
  async function save(draft:boolean) {
    if(!config.title.trim()||!config.description.trim()||(config.sections??[]).some(x=>!x.heading.trim())) { setError("Add a headline, an introduction and a heading for every text section."); return; }
    if((config.links??[]).some(l=>!l.title.trim()||!/^https?:\/\//i.test(l.url.trim()))) { setError("Every Elsewhere link needs a title and an address starting with https://."); return; }
    setSaving(true); setError("");
    const { draft: _old, publish: _flag, ...input } = config;
    try {
      await getApi().updateHomepageConfig(draft ? { ...input, draft: true } : { ...input, publish: true });
      setHasDraft(draft);
      toast(draft ? "Draft saved. Visitors still see the published page." : "Homepage published");
    } catch { setError("Could not save the homepage. Please try again."); }
    finally { setSaving(false); }
  }
  const sections = config.sections ?? [];
  const setSections = (next: typeof sections) => setConfig(current=>({...current,sections:next}));
  const edit = (index:number, patch:Partial<(typeof sections)[number]>) => setSections(sections.map((s,i)=>i===index?{...s,...patch}:s));
  function shift(index:number, other:number) {
    const next=[...sections];
    [next[index],next[other]]=[next[other],next[index]];
    setSections(next);
  }

  if(loading) return <Skeleton />;
  const flag = (kind:Kind) => `show_${kind}s` as const;
  const tabs = [["intro","Intro"],["more","More sections"],["layout","Layout"],["post","Posts"],["bookmark","Links"],["project","Projects"],["collection","Collections"],["elsewhere","Elsewhere"],["note","Notes"]] as const;
  const kind = tab==="bookmark"||tab==="project"||tab==="collection" ? tab : null;
  const order = blockOrder(config.order), off = config.hidden_blocks ?? [], own = config.links ?? [];
  const setOwn = (links: typeof own) => setConfig(c=>({...c,links}));
  const swap = (at:number, to:number) => { const next=[...order]; [next[at],next[to]]=[next[to],next[at]]; setConfig(c=>({...c,order:next})); };
  const entry = tab==="post"||tab==="note" ? tab : null;
  const mine = sections.map((s,i)=>({s,i})).filter(x=>kindOf(x.s.id)===entry);
  // Chosen items first, in homepage order, then the rest.
  const rows = kind ? [...lists[kind]].filter(i=>i.visibility==="public").sort((a,b)=>{
    const ids=selected(kind), x=ids.indexOf(a.id), y=ids.indexOf(b.id);
    return (x<0?ids.length:x)-(y<0?ids.length:y);
  }) : [];
  return <form onSubmit={e=>{e.preventDefault(); void save(false);}}>
    <div className="head"><h2>Homepage</h2><span className="inline-actions">
      <button className="btn" type="button" aria-pressed={preview} onClick={()=>setPreview(v=>!v)}>Preview</button>
      <button className="btn" type="button" disabled={saving} onClick={()=>void save(true)}>Save draft</button>
      <button className="btn primary" type="submit" disabled={saving}>{saving?"Saving…":"Publish"}</button>
    </span></div>
    {hasDraft && <p className="muted">You are editing an unpublished draft.</p>}
    {error && <Notice>{error}</Notice>}
    <div className="segments tabs" role="group" aria-label="Homepage part">{tabs.map(([value,label])=><button type="button" key={value} aria-pressed={tab===value} onClick={()=>setTab(value)}>{label}</button>)}</div>
    <div className={preview?"editor split":"editor"}>
      <div>
        {tab==="intro" && <>
          <label className="field"><span>Headline</span><input value={config.title} maxLength={120} onChange={e=>setConfig({...config,title:e.target.value})}/></label>
          <label className="field"><span>Introduction</span><textarea value={config.description} maxLength={300} rows={3} onChange={e=>setConfig({...config,description:e.target.value})}/></label>
        </>}
        {tab==="more" && <MoreSections value={config.extras ?? {}} onChange={extras=>setConfig(c=>({...c,extras}))} />}
        {kind && <>
          <label className="line"><input type="checkbox" className="switch" checked={config[flag(kind)]} onChange={e=>setConfig({...config,[flag(kind)]:e.target.checked})}/><strong>Show {labels[kind].toLowerCase()} section</strong></label>
          {!rows.length && <p className="muted">Nothing public yet. Set items to Public in your library.</p>}
          {rows.map(item=>{ const at=selected(kind).indexOf(item.id); return <div className="line" key={item.id}>
            <input type="checkbox" className="switch" aria-label={`Feature ${item.title}`} checked={at>=0} onChange={()=>toggle(kind,item.id)}/>
            <span>{item.title}</span>
            {at>=0 && <><button type="button" className="mini" disabled={at===0} onClick={()=>move(kind,at,-1)} aria-label="Move up">↑</button>
            <button type="button" className="mini" disabled={at===selected(kind).length-1} onClick={()=>move(kind,at,1)} aria-label="Move down">↓</button></>}
          </div>;})}
        </>}
        {tab==="layout" && <>
          <p className="muted">Switch blocks on or off and set their order. A block with nothing in it stays off the page; fill the newer ones under More sections. Links, Projects and Collections also need their own switch on. Photos and Files fill up from your Library.</p>
          {order.map((id,at)=><div className="line" key={id}>
            <input type="checkbox" className="switch" aria-label={"Show " + blockLabel(id)} checked={!off.includes(id)} onChange={()=>setConfig(c=>({...c,hidden_blocks:off.includes(id)?off.filter(x=>x!==id):[...off,id]}))}/>
            <span>{blockLabel(id)}</span>
            <button type="button" className="mini" disabled={at===0} onClick={()=>swap(at,at-1)} aria-label="Move up">↑</button>
            <button type="button" className="mini" disabled={at===order.length-1} onClick={()=>swap(at,at+1)} aria-label="Move down">↓</button>
          </div>)}
        </>}
        {tab==="elsewhere" && <>
          {own.map((l,i)=><div className="block" key={l.id}>
            {(["title","url","note"] as const).map(k=><input key={k} aria-label={k} placeholder={k==="url"?"https://":k} value={l[k]} maxLength={k==="url"?500:k==="note"?200:120} onChange={e=>setOwn(own.map((x,j)=>j===i?{...x,[k]:e.target.value}:x))}/>)}
            <button type="button" className="mini" onClick={()=>setOwn(own.filter((_,j)=>j!==i))}>Remove</button>
          </div>)}
          <button type="button" className="btn" disabled={own.length>=30} onClick={()=>setOwn([...own,{id:"lnk_"+crypto.randomUUID(),title:"",url:"",note:""}])}>Add link</button>
        </>}
        {entry && <>
          {mine.map(({s:section,i:index},at)=>{ const {image,text}=splitBody(section.body); return <details key={section.id} className="block">
            <summary>{section.heading||"Untitled"}{section.hidden&&<span className="muted"> (hidden)</span>}</summary>
            <input aria-label="Title" value={section.heading} maxLength={120} onChange={e=>edit(index,{heading:e.target.value})}/>
            <input aria-label="Image address" type="url" placeholder="Image address, https:// (optional)" value={image} maxLength={500} onChange={e=>edit(index,{body:joinBody(e.target.value,text)})}/>
            <textarea aria-label="Text" rows={8} maxLength={2000-(section.body.length-text.length)} value={text} onChange={e=>edit(index,{body:joinBody(image,e.target.value)})}/>
            <span className="inline-actions">
              <button type="button" className="mini" disabled={at===0} onClick={()=>shift(index,mine[at-1].i)} aria-label="Move up">↑</button>
              <button type="button" className="mini" disabled={at===mine.length-1} onClick={()=>shift(index,mine[at+1].i)} aria-label="Move down">↓</button>
              <button type="button" className="mini" onClick={()=>edit(index,{hidden:!section.hidden})}>{section.hidden?"Show":"Hide"}</button>
              <button type="button" className="mini" onClick={()=>{ if(window.confirm(`Delete “${section.heading||"this entry"}”? It leaves the site when you publish.`)) setSections(sections.filter((_,i)=>i!==index)); }}>Delete</button>
            </span>
          </details>;})}
          <button type="button" className="btn" disabled={sections.length>=MAX_SECTIONS} onClick={()=>setSections([...sections,{id:`${entry}_${crypto.randomUUID()}`,heading:`New ${entry}`,body:""}])}>Add {entry}</button>
          <p className="muted">{sections.length} of {MAX_SECTIONS} posts and notes used.</p>
        </>}
      </div>
      {preview && <aside className="mock" aria-label="Preview">
        <h2>{config.title}</h2><p>{config.description}</p>
        {order.filter(id=>!off.includes(id)).map(id=>{
          const lib = id==="links"?"bookmark":id==="projects"?"project":id==="collections"?"collection":null;
          const more = config.extras ?? {};
          const extra: Partial<Record<typeof id, string[]>> = { now: more.now ? [more.now] : [], quote: more.quote ? [more.quote] : [], timeline: (more.timeline??[]).map(t=>t.title), interests: more.interests?.filter(Boolean) ?? [], contact: [more.contact, more.email].filter(Boolean) as string[], latest: ["Your newest public items"], glance: ["Counts of what you have shared"] };
          const titles = extra[id] ?? (id==="photos"||id==="files" ? ["Published from your Library"] : lib ? (config[flag(lib)] ? selected(lib).flatMap(x=>lists[lib].filter(i=>i.id===x&&i.visibility==="public").map(i=>i.title)) : [])
            : id==="elsewhere" ? own.map(l=>l.title) : sections.filter(x=>!x.hidden&&kindOf(x.id)===(id==="notes"?"note":"post")).map(x=>x.heading));
          return titles.length ? <div key={id}><h3>{blockLabel(id)}</h3>{titles.map((t,i)=><p key={i}>{t}</p>)}</div> : null;
        })}
      </aside>}
    </div>
  </form>;
}
