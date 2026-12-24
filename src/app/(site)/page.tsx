"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Reveal } from "./Reveal";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EB_Garamond } from "next/font/google";
import "./home.css";
import { Plate } from "./Art";
import { getApi } from "@/lib/api";
import { LinkCards } from "./LinkCards";
import { DEFAULT_SECTIONS, kindOf, splitBody, blockOrder, blockLabel, type BlockId } from "@/lib/sections";
import type { HomepageConfig, Bookmark, Section, Project, Collection } from "@/lib/api/types";

const fallback: Partial<HomepageConfig> & { title: string; description: string } =
  { title: "A place for things worth keeping", description: "Posts, links and notes, gathered with care." };

const book = EB_Garamond({ subsets: ["latin"], style: ["normal", "italic"], variable: "--book" });

async function read<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(path);
  return ((await res.json()) as { data: T }).data;
}

const roman = (n: number) => ["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"][n] ?? String(n + 1);

const entry = (s: Section) => { const { image, text } = splitBody(s.body); return { id: s.id, title: s.heading, image, text }; };

const pick = <T extends { id: string }>(all: T[], ids?: string[]) => ids ? ids.flatMap(id => all.filter(x => x.id === id)) : all;

export default function Home() {
  const [config, setConfig] = useState(fallback);
  const [data, setData] = useState<{ links: Bookmark[]; projects: Project[]; collections: Collection[] }>({ links: [], projects: [], collections: [] });
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const router = useRouter();
  const taps = useRef<number[]>([]);
  // Five taps on the heart within four seconds opens the admin, or sign in if there is no session.
  const knock = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter(t => now - t < 4000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      getApi().getSession().then(() => router.push("/dashboard"), () => router.push("/login"));
    }
  };
  useEffect(() => {
    let active = true;
    const list = <T,>(name: string) => read<T[]>("/api/v1/public/" + name).catch(() => [] as T[]);
    Promise.all([read<typeof fallback | null>("/api/v1/public/homepage"), list<Bookmark>("bookmarks"), list<Project>("projects"), list<Collection>("collections")])
      .then(([settings, links, projects, collections]) => {
        if (!active) return;
        if (settings) setConfig({ ...fallback, ...settings });
        setData({ links, projects, collections }); setState("ready");
      })
      .catch(() => { if (active) setState("failed"); });
    return () => { active = false; };
  }, []);

  const sections = (config.sections ?? DEFAULT_SECTIONS).filter(s => !s.hidden);
  const posts = sections.filter(s => kindOf(s.id) === "post");
  const notes = sections.filter(s => kindOf(s.id) === "note");
  const links = config.show_bookmarks ? pick(data.links, config.selected_bookmark_ids) : [];
  const projects = config.show_projects ? pick(data.projects, config.selected_project_ids) : [];
  const collections = config.show_collections ? pick(data.collections, config.selected_collection_ids) : [];
  const own = config.links ?? [];

  const content: Record<BlockId, React.ReactNode> = {
    posts: posts.length ? <LinkCards items={posts.map(entry)} /> : null,
    links: links.length ? <LinkCards items={links.map(l => ({ id: l.id, url: l.url, title: l.title, note: l.description }))} /> : null,
    elsewhere: own.length ? <LinkCards items={own} /> : null,
    projects: projects.length ? <LinkCards items={projects.map(p => ({ id: p.id, title: p.title, url: p.url || undefined, note: p.description }))} /> : null,
    collections: collections.length ? <LinkCards items={collections.map(c => ({ id: c.id, title: c.title, note: c.description }))} /> : null,
    notes: notes.length ? <LinkCards notes items={notes.map(entry)} /> : null,
  };
  const shown = blockOrder(config.order).filter(id => !config.hidden_blocks?.includes(id) && content[id]);

  return <div className={"b " + book.variable}>
    <div className="b-ribbon" aria-hidden="true" />
    <div className="b-title">
      <h1>{config.title}</h1>
      <button type="button" className="b-orn" aria-label="Ornament" onClick={knock}>❦</button>
      <p>{config.description}</p>
    </div>

    {state !== "ready" ? <p className="b-empty">{state === "loading" ? "Turning the pages…" : "The page could not be loaded. Refresh to try again."}</p> : <>
      {shown.length > 1 && <Reveal><nav className="b-contents" aria-label="Contents">
        <h2>Contents</h2>
        {shown.map((id, i) => <a key={id} href={"#" + id}><span>{blockLabel(id)}</span><i /><span>{roman(i)}</span></a>)}
      </nav></Reveal>}
      {shown.map((id, i) => <Fragment key={id}>
        {i % 2 === 1 && <div className="b-plate"><Plate kind={((i - 1) / 2) % 3} /></div>}
        <section id={id} aria-labelledby={id + "-h"}><h2 id={id + "-h"}>{blockLabel(id)}</h2>{content[id]}</section>
      </Fragment>)}
    </>}

    <Reveal><nav className="b-end" aria-label="More pages">
      <span className="b-orn" aria-hidden="true">❦</span>
      <p>{[["/writing", "Writing"], ["/photographs", "Gallery"], ["/work", "Projects"], ["/about", "About"]].map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}</p>
    </nav></Reveal>
  </div>;
}
