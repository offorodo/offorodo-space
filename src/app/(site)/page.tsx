"use client";

import { useEffect, useState } from "react";
import { Reveal } from "./Reveal";
import Link from "next/link";
import { EB_Garamond } from "next/font/google";
import "./home.css";
import { DEFAULT_SECTIONS, kindOf, splitBody } from "@/lib/sections";
import type { HomepageConfig, Bookmark, Section } from "@/lib/api/types";

const fallback: Pick<HomepageConfig, "title" | "description" | "show_bookmarks" | "sections" | "selected_bookmark_ids"> =
  { title: "A place for things worth keeping", description: "Posts, links and notes, gathered with care.", show_bookmarks: false, selected_bookmark_ids: undefined as unknown as string[] };

const book = EB_Garamond({ subsets: ["latin"], style: ["normal", "italic"], variable: "--book" });

async function read<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(path);
  return ((await res.json()) as { data: T }).data;
}

const roman = (n: number) => ["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"][n] ?? String(n + 1);

function Entry({ item, numeral }: { item: Section; numeral?: string }) {
  const { image, text } = splitBody(item.body);
  const long = text.length > 420;
  return <Reveal className="b-entry">
    <article>
      {numeral && <span className="b-num" aria-hidden="true">{numeral}</span>}
      <h3>{item.heading}</h3>
      {image.startsWith("https://") && <img src={image} alt="" loading="lazy" />}
      <p className="b-text">{long ? `${text.slice(0, 380).trimEnd()}…` : text}</p>
      {long && <details><summary>Read in full</summary><p>{text}</p></details>}
    </article>
  </Reveal>;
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

  const postsEmpty = note(posts.length, "No posts yet.");
  const linksEmpty = note(config.show_bookmarks ? chosen.length : 0, "No links yet.");
  const notesEmpty = note(notes.length, "No notes yet.");
  const contents = [["posts", "Posts"], ["links", "Links"], ["notes", "Notes"]];

  return <div className={`b ${book.variable}`}>
    <div className="b-ribbon" aria-hidden="true" />
    <div className="b-title">
      <h1>{config.title}</h1>
      <span className="b-orn" aria-hidden="true">❦</span>
      <p>{config.description}</p>
    </div>

    <Reveal><nav className="b-contents" aria-label="Contents">
      <h2>Contents</h2>
      {contents.map(([id, label], i) => <a key={id} href={`#${id}`}><span>{label}</span><i /><span>{roman(i)}</span></a>)}
    </nav></Reveal>

    <section id="posts" aria-labelledby="posts-h">
      <Reveal><h2 id="posts-h">Posts</h2></Reveal>
      {postsEmpty ? <p className="b-empty">{postsEmpty}</p> : posts.map((s, i) => <Entry key={s.id} item={s} numeral={roman(i)} />)}
    </section>

    <section id="links" aria-labelledby="links-h">
      <Reveal><h2 id="links-h">Links</h2></Reveal>
      {linksEmpty ? <p className="b-empty">{linksEmpty}</p> : <ol>{chosen.map(l => <li key={l.id}><Reveal>
        <a href={l.url} target="_blank" rel="noreferrer">{l.title}</a>
        <p>{l.description}{l.category && <em> {l.category}.</em>}</p>
      </Reveal></li>)}</ol>}
    </section>

    <section id="notes" aria-labelledby="notes-h">
      <Reveal><h2 id="notes-h">Notes</h2></Reveal>
      {notesEmpty ? <p className="b-empty">{notesEmpty}</p> : <div className="b-notes">{notes.map(s => <Entry key={s.id} item={s} />)}</div>}
    </section>

    <Reveal><nav className="b-end" aria-label="More pages">
      <span className="b-orn" aria-hidden="true">❦</span>
      <p>{[["/writing", "Writing"], ["/photographs", "Gallery"], ["/work", "Projects"], ["/about", "About"]].map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}</p>
    </nav></Reveal>
  </div>;
}
