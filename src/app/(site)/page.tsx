"use client";

import { useEffect, useState } from "react";
import { Plate } from "./Art";
import { Reveal } from "./Reveal";
import { DEFAULT_SECTIONS, kindOf, splitBody } from "@/lib/sections";
import type { HomepageConfig, Bookmark, Section } from "@/lib/api/types";

const fallback: Pick<HomepageConfig, "title" | "description" | "show_bookmarks" | "sections" | "selected_bookmark_ids"> =
  { title: "A place for things worth keeping", description: "Posts, links and notes, gathered with care.", show_bookmarks: false, selected_bookmark_ids: undefined as unknown as string[] };

async function read<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(path);
  return ((await res.json()) as { data: T }).data;
}

function Entry({ item, index }: { item: Section; index: number }) {
  const { image, text } = splitBody(item.body);
  const long = text.length > 180;
  return <Reveal delay={(index % 3) * 120} className="card">
    <article>
      <div className="frame">{image.startsWith("https://") ? <img src={image} alt="" loading="lazy" /> : <Plate kind={index % 3} />}</div>
      <h3>{item.heading}</h3>
      <p className="preview">{long ? `${text.slice(0, 160).trimEnd()}…` : text}</p>
      {long && <details><summary>Read in full</summary><p>{text}</p></details>}
    </article>
  </Reveal>;
}

function Part({ id, title, empty, children }: { id: string; title: string; empty: string | null; children: React.ReactNode }) {
  return <section className="part" id={id} aria-labelledby={`${id}-h`}>
    <Reveal><h2 id={`${id}-h`}>{title}</h2></Reveal>
    {empty ? <p className="empty">{empty}</p> : <div className={`grid ${id}`}>{children}</div>}
  </section>;
}

export default function Home() {
  const [config, setConfig] = useState(fallback);
  const [links, setLinks] = useState<Bookmark[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    let active = true;
    Promise.all([read<typeof fallback | null>("/api/v1/public/homepage"), read<Bookmark[]>("/api/v1/public/bookmarks")])
      .then(([settings, bookmarks]) => {
        if (!active) return;
        if (settings) setConfig({ ...fallback, ...settings });
        setLinks(bookmarks ?? []); setState("ready");
      })
      .catch(() => { if (active) setState("failed"); });
    return () => { active = false; };
  }, []);

  const sections = (config.sections ?? DEFAULT_SECTIONS).filter(s => !s.hidden);
  const posts = sections.filter(s => kindOf(s.id) === "post");
  const notes = sections.filter(s => kindOf(s.id) === "note");
  const chosen = config.selected_bookmark_ids
    ? config.selected_bookmark_ids.flatMap(id => links.filter(l => l.id === id))
    : links;
  const note = (count: number, none: string) =>
    state === "loading" ? "Turning the pages…" : state === "failed" ? "This section could not be loaded. Refresh to try again." : count ? null : none;

  return <>
    <div className="cover">
      <h1>{config.title}</h1>
      <div className="vista"><Plate kind={0} /></div>
      <div className="standfirst">
        <p>{config.description}</p>
        <nav aria-label="Sections"><a href="#posts">Posts</a><a href="#links">Links</a><a href="#notes">Notes</a></nav>
      </div>
    </div>
    <Part id="posts" title="Posts" empty={note(posts.length, "No posts yet.")}>
      {posts.map((p, i) => <Entry key={p.id} item={p} index={i} />)}
    </Part>
    <Part id="links" title="Links" empty={note(config.show_bookmarks ? chosen.length : 0, "No links yet.")}>
      {chosen.map((l, i) => <Reveal key={l.id} delay={(i % 3) * 120} className="card">
        <article>
          <a className="whole" href={l.url} target="_blank" rel="noreferrer">
            <div className="frame"><Plate kind={(i + 1) % 3} /></div>
            <h3>{l.title}</h3>
          </a>
          <p className="preview">{l.description}</p>
          <p className="source">{l.category}</p>
        </article>
      </Reveal>)}
    </Part>
    <Part id="notes" title="Notes" empty={note(notes.length, "No notes yet.")}>
      {notes.map((p, i) => <Entry key={p.id} item={p} index={i + 2} />)}
    </Part>
  </>;
}
