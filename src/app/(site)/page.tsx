"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Art } from "./Art";

type Config = { title: string; description: string; show_projects: boolean; show_bookmarks: boolean; show_collections: boolean; selected_project_ids?:string[]; selected_bookmark_ids?:string[]; selected_collection_ids?:string[] };
type Project = { id:string; title:string; description:string; url:string; category:string; preview_url:string|null; repository_url:string|null };
type Bookmark = { id:string; title:string; description:string; url:string; category:string };
type Collection = { id:string; title:string; description:string };

const fallback: Config = { title:"A place for things worth keeping", description:"Projects, notes, photographs and ideas, gathered with care.", show_projects:true, show_bookmarks:false, show_collections:false };\n\nfunction curated<T extends {id:string}>(items:T[], ids?:string[]) { return ids ? ids.map(id=>items.find(item=>item.id===id)).filter((item):item is T=>Boolean(item)) : items; }

async function readData<T>(path:string):Promise<T[]> {
  const response = await fetch(path, { credentials:"include", cache:"no-store" });
  if (!response.ok) return [];
  const payload = await response.json() as { data?: T[] };
  return Array.isArray(payload.data) ? payload.data : [];
}

export default function Home() {
  const [config,setConfig] = useState<Config>(fallback);
  const [projects,setProjects] = useState<Project[]>([]);
  const [bookmarks,setBookmarks] = useState<Bookmark[]>([]);
  const [collections,setCollections] = useState<Collection[]>([]);
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/v1/public/homepage",{cache:"no-store"}).then(r=>r.ok?r.json():null).catch(()=>null),
      readData<Project>("/api/v1/public/projects"),
      readData<Bookmark>("/api/v1/public/bookmarks"),
      readData<Collection>("/api/v1/public/collections")
    ]).then(([settings,p,b,c]) => {
      if (!active) return;
      if (settings?.data) setConfig({...fallback,...settings.data});
      setProjects(p); setBookmarks(b); setCollections(c);
    });
    return () => { active = false; };
  }, []);
  const poem = ["There is no Frigate like a Book","To take us Lands away","Nor any Coursers like a Page","Of prancing Poetry –","This Traverse may the poorest take","Without oppress of Toll –","How frugal is the Chariot","That bears the Human Soul –"];
  return (
    <>
      <section className="spread">
        <div className="verso">
          <h1>{config.title}</h1>
          <p>{config.description}</p>
          <Art />
        </div>
        <figure className="recto">
          <blockquote>{poem.map((l) => <span key={l}>{l}</span>)}</blockquote>
          <figcaption>Emily Dickinson</figcaption>
        </figure>
      </section>
      {config.show_projects && projects.length > 0 && <section className="story">
        <h2>Selected work</h2>
        <div className="public-grid">{curated(projects,config.selected_project_ids).map(item=><article className="public-entry" key={item.id}>
          <p className="eyebrow">{item.category}</p><h3>{item.title}</h3><p>{item.description}</p>
          <a href={item.url} target="_blank" rel="noreferrer">Visit project ↗</a>
          {item.repository_url && <a href={item.repository_url} target="_blank" rel="noreferrer">Source ↗</a>}
        </article>)}</div>
      </section>}
      {config.show_bookmarks && bookmarks.length > 0 && <section className="story">
        <h2>Collected links</h2>
        <div className="public-grid">{curated(bookmarks,config.selected_bookmark_ids).map(item=><article className="public-entry" key={item.id}>
          <p className="eyebrow">{item.category}</p><h3>{item.title}</h3><p>{item.description}</p>
          <a href={item.url} target="_blank" rel="noreferrer">Open link ↗</a>
        </article>)}</div>
      </section>}
      {config.show_collections && collections.length > 0 && <section className="story">
        <h2>Collections</h2>
        <div className="public-grid">{curated(collections,config.selected_collection_ids).map(item=><article className="public-entry" key={item.id}>
          <h3>{item.title}</h3><p>{item.description}</p>
        </article>)}</div>
      </section>}
      <section className="story">
        <h2>The workshop</h2>
        <p className="drop">Some things begin as a small irritation or a passing curiosity. Here they are given room to become something useful, then tended and revised.</p>
      </section>
      <section className="story">
        <h2>The commonplace book</h2>
        <p>Readers once copied the lines they could not bear to lose into a single volume. This is that habit, carried on with newer tools.</p>
      </section>
    </>
  );
}
