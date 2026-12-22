"use client";

import { useEffect, useMemo, useState } from "react";
import { getApi, type HomepageConfig, type Project, type Bookmark, type Collection } from "@/lib/api";
import { Notice, Skeleton } from "./ui";
import { toast } from "./toast";
import { DEFAULT_SECTIONS } from "@/lib/sections";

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
const labels: Record<Kind,string> = { project:"Projects", bookmark:"Bookmarks", collection:"Collections" };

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
    }).catch(() => setError("Could not load homepage settings and library items."))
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
  function shift(index:number, step:-1|1) {
    const next=[...sections];
    [next[index],next[index+step]]=[next[index+step],next[index]];
    setSections(next);
  }

  if(loading) return <><h1>Homepage</h1><Skeleton /></>;
  return <section className="panel">
    <h1>Public homepage</h1>
    <p className="muted">Curate exactly what visitors can see. Only items already marked Public are eligible to appear.</p>
    {hasDraft && <Notice>You are editing an unpublished draft.</Notice>}
    <form onSubmit={e=>{e.preventDefault(); void save(false);}} className="stack">
      <label className="field"><span>Headline</span><input value={config.title} maxLength={120} required onChange={e=>setConfig({...config,title:e.target.value})}/></label>
      <label className="field"><span>Introduction</span><textarea value={config.description} maxLength={300} required rows={3} onChange={e=>setConfig({...config,description:e.target.value})}/></label>
      {(["project","bookmark","collection"] as Kind[]).map(kind => {
        const enabled=kind==="project"?config.show_projects:kind==="bookmark"?config.show_bookmarks:config.show_collections;
        const toggleEnabled=(value:boolean)=>setConfig(current=>({...current,[kind==="project"?"show_projects":kind==="bookmark"?"show_bookmarks":"show_collections"]:value}));
        const eligible=lists[kind].filter(item=>item.visibility==="public");
        const ids=selected(kind);
        const ordered=ids.map(id=>eligible.find(item=>item.id===id)).filter(Boolean) as typeof eligible;
        return <fieldset className="stack" key={kind}>
          <legend>{labels[kind]}</legend>
          <label className="check-row"><input type="checkbox" checked={enabled} onChange={e=>toggleEnabled(e.target.checked)}/><span>Show on homepage</span></label>
          {eligible.length===0 ? <p className="muted">No public {kind}s yet. Change an item&apos;s visibility to Public first.</p> :
            <div className="stack">{eligible.map(item=><label className="check-row" key={item.id}>
              <input type="checkbox" checked={ids.includes(item.id)} onChange={()=>toggle(kind,item.id)}/>
              <span>{item.title}</span>
            </label>)}</div>}
          {ordered.length>0 && <div className="stack">
            <p><strong>Homepage order</strong></p>
            {ordered.map((item,index)=><div className="check-row" key={item.id}>
              <span>{index+1}. {item.title}</span>
              <span className="inline-actions">
                <button type="button" className="button button-small" disabled={index===0} onClick={()=>move(kind,index,-1)} aria-label="Move up">↑</button>
                <button type="button" className="button button-small" disabled={index===ordered.length-1} onClick={()=>move(kind,index,1)} aria-label="Move down">↓</button>
              </span>
            </div>)}
          </div>}
        </fieldset>;
      })}
      <fieldset className="stack">
        <legend>Text sections</legend>
        {sections.map((section,index)=><div className="stack section-edit" key={section.id}>
          <label className="field"><span>Heading</span><input value={section.heading} maxLength={120} required onChange={e=>edit(index,{heading:e.target.value})}/></label>
          <label className="field"><span>Text</span><textarea rows={3} maxLength={2000} value={section.body} onChange={e=>edit(index,{body:e.target.value})}/></label>
          <span className="inline-actions">
            <button type="button" className="button" disabled={index===0} onClick={()=>shift(index,-1)} aria-label="Move section up">↑</button>
            <button type="button" className="button" disabled={index===sections.length-1} onClick={()=>shift(index,1)} aria-label="Move section down">↓</button>
            <button type="button" className="button" aria-pressed={Boolean(section.hidden)} onClick={()=>edit(index,{hidden:!section.hidden})}>{section.hidden?"Hidden":"Hide"}</button>
            <button type="button" className="button" onClick={()=>{ if(window.confirm(`Remove “${section.heading||"this section"}”?`)) setSections(sections.filter((_,i)=>i!==index)); }}>Remove</button>
          </span>
        </div>)}
        <div><button type="button" className="button" disabled={sections.length>=20} onClick={()=>setSections([...sections,{id:crypto.randomUUID(),heading:"New section",body:""}])}>Add section</button></div>
      </fieldset>
      {error && <Notice>{error}</Notice>}
      <div className="inline-actions">
        <button className="button primary" type="submit" disabled={saving}>{saving?"Saving…":"Publish"}</button>
        <button className="button" type="button" disabled={saving} onClick={e=>{ if(e.currentTarget.form?.reportValidity()) void save(true); }}>Save draft</button>
        <button className="button button-secondary" type="button" onClick={()=>setPreview(v=>!v)}>{preview?"Hide preview":"Preview"}</button>
      </div>
      {preview && <section className="panel">
        <p className="eyebrow">Preview · unsaved changes</p><h2>{config.title}</h2><p>{config.description}</p>
        {(["project","bookmark","collection"] as Kind[]).map(kind=>{
          const enabled=kind==="project"?config.show_projects:kind==="bookmark"?config.show_bookmarks:config.show_collections;
          const ordered=selected(kind).map(id=>lists[kind].find(item=>item.id===id && item.visibility==="public")).filter(Boolean);
          return enabled && ordered.length>0 ? <div key={kind}><h3>{labels[kind]}</h3><ul>{ordered.map(item=><li key={item!.id}>{item!.title}</li>)}</ul></div>:null;
        })}
        {sections.filter(x=>!x.hidden).map(x=><div key={x.id}><h3>{x.heading}</h3><p>{x.body}</p></div>)}
      </section>}
    </form>
  </section>;
}
