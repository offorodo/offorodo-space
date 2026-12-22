"use client";

import { useEffect, useMemo, useState } from "react";
import { getApi, type HomepageConfig, type Project, type Bookmark, type Collection } from "@/lib/api";
import { Notice, Skeleton } from "./ui";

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
  const [saved,setSaved] = useState(false);
  const [preview,setPreview] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getApi().getHomepageConfig(controller.signal),
      getApi().getProjects(controller.signal),
      getApi().getBookmarks(controller.signal),
      getApi().getCollections(controller.signal),
    ]).then(([settings,p,b,c]) => {
      setConfig({...defaults,...settings,
        selected_project_ids:settings.selected_project_ids ?? [],
        selected_bookmark_ids:settings.selected_bookmark_ids ?? [],
        selected_collection_ids:settings.selected_collection_ids ?? [],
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
    setSaved(false);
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
  async function save(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setSaved(false);
    try { setConfig(await getApi().updateHomepageConfig(config)); setSaved(true); }
    catch { setError("Could not save homepage settings. Please try again."); }
    finally { setSaving(false); }
  }

  if(loading) return <><h1>Homepage</h1><Skeleton /></>;
  return <section className="panel">
    <h1>Public homepage</h1>
    <p className="muted">Curate exactly what visitors can see. Only items already marked Public are eligible to appear.</p>
    <form onSubmit={save} className="stack">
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
          <label className="check-row"><input type="checkbox" checked={enabled} onChange={e=>toggleEnabled(e.target.checked)}/><span>Show this section on my homepage</span></label>
          <p className="muted">{eligible.length} public item(s) available · {ids.length} selected</p>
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
      {error && <Notice>{error}</Notice>}
      {saved && <p role="status" className="muted">Homepage settings saved.</p>}
      <div className="inline-actions">
        <button className="button" type="submit" disabled={saving}>{saving?"Saving…":"Save homepage"}</button>
        <button className="button button-secondary" type="button" onClick={()=>setPreview(v=>!v)}>{preview?"Hide preview":"Preview selection"}</button>
      </div>
      {preview && <section className="panel">
        <p className="eyebrow">Preview · unsaved changes</p><h2>{config.title}</h2><p>{config.description}</p>
        {(["project","bookmark","collection"] as Kind[]).map(kind=>{
          const enabled=kind==="project"?config.show_projects:kind==="bookmark"?config.show_bookmarks:config.show_collections;
          const ordered=selected(kind).map(id=>lists[kind].find(item=>item.id===id && item.visibility==="public")).filter(Boolean);
          return enabled && ordered.length>0 ? <div key={kind}><h3>{labels[kind]}</h3><ul>{ordered.map(item=><li key={item!.id}>{item!.title}</li>)}</ul></div>:null;
        })}
      </section>}
    </form>
  </section>;
}
