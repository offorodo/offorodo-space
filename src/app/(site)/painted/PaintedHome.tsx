"use client";

import { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EB_Garamond } from "next/font/google";
import "./home.css";
import { extraBlocks } from "../Extras";
import "../paper/paper.css";
import { Scene } from "../paper/Scene";
import { Shot } from "@/components/Shot";
import { getApi } from "@/lib/api";
import { Photos, Files } from "../Published";
import { placeOf, type LibraryFile } from "@/lib/library";
import { DEFAULT_SECTIONS, kindOf, splitBody, blockOrder, blockLabel, type BlockId } from "@/lib/sections";
import type { HomepageConfig, Bookmark, Section, Project, Collection } from "@/lib/api/types";

const book = EB_Garamond({ subsets: ["latin"], style: ["normal", "italic"], variable: "--book" });

const entry = (s: Section) => { const { image, text } = splitBody(s.body); return { id: s.id, title: s.heading, image: image.startsWith("https://") ? image : "", text }; };
const pick = <T extends { id: string }>(all: T[], ids?: string[]) => ids ? ids.flatMap(id => all.filter(x => x.id === id)) : all;

/** A screenshot service cannot reach addresses on your own machine or network. */
function publicHost(url = "") {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return /^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || !h.includes(".") ? "" : h;
  } catch { return ""; }
}

/** The page's preview; where there is none, a corner of the painting. */
function Picture({ url, image }: { url?: string; image?: string }) {
  const art = <i className="hm-art" />;
  return <span className="hm-picture">
    {image ? <img src={image} alt="" loading="lazy" /> : publicHost(url) ? <Shot url={url!} fallback={art} /> : art}
  </span>;
}

type Linked = { id: string; title: string; url?: string; note?: string };

function Out({ url, className, children }: { url?: string; className: string; children: React.ReactNode }) {
  return url ? <a className={className} href={url} target="_blank" rel="noreferrer">{children}</a> : <div className={className}>{children}</div>;
}

/** Links read like a bibliography: a small view of the page beside its entry. */
const Index = ({ items }: { items: Linked[] }) => <ul className="hm-index">
  {items.map(item => <li key={item.id}><Out url={item.url} className="hm-ref">
    <Picture url={item.url} />
    <span><strong>{item.title}</strong>{item.note && <span>{item.note}</span>}{publicHost(item.url) && <small>{publicHost(item.url)}</small>}</span>
  </Out></li>)}
</ul>;

/** Projects are full spreads, picture and words trading sides. */
const Spreads = ({ items }: { items: Linked[] }) => <div className="hm-spreads">
  {items.map(item => <Out key={item.id} url={item.url} className="hm-spread">
    <Picture url={item.url} />
    <span><strong>{item.title}</strong>{item.note && <span>{item.note}</span>}{publicHost(item.url) && <small>Visit {publicHost(item.url)}</small>}</span>
  </Out>)}
</div>;

function Posts({ items }: { items: ReturnType<typeof entry>[] }) {
  return <div className="hm-posts">
    {items.map((p, i) => <article key={p.id} className={i ? "hm-post" : "hm-post hm-lead"}>
      {(i === 0 || p.image) && <Picture image={p.image} />}
      <h3>{p.title}</h3>
      <p>{p.text.length > 280 ? p.text.slice(0, 260).trimEnd() + "…" : p.text}</p>
      {p.text.length > 280 && <details><summary>Read in full</summary><p>{p.text}</p></details>}
    </article>)}
  </div>;
}

/** Tilted pastel notes; a picture, if any, sits in a circle at the bottom. */
const Notes = ({ items }: { items: ReturnType<typeof entry>[] }) => <div className="hm-notes">
  {items.map(n => <article key={n.id} className="hm-note" tabIndex={0}>
    <h3>{n.title}</h3>
    <p>{n.text.length > 320 ? n.text.slice(0, 300).trimEnd() + "…" : n.text}</p>
    {n.text.length > 320 && <details><summary>Read in full</summary><p>{n.text}</p></details>}
    {n.image && <img src={n.image} alt="" loading="lazy" />}
  </article>)}
</div>;

/** Collections stand as books on a shelf. */
const Shelf = ({ items }: { items: Collection[] }) => <ul className="hm-shelf">
  {items.map(c => <li key={c.id}><strong>{c.title}</strong>{c.description && <span>{c.description}</span>}</li>)}
</ul>;

export type HomeProps = { config: HomepageConfig; data: { links: Bookmark[]; projects: Project[]; collections: Collection[]; files: LibraryFile[] } };

/** `paper` swaps the painted frontispiece for the paper-cut one; the chapters below are shared. */
export default function PaintedHome({ config, data, paper = false }: HomeProps & { paper?: boolean }) {
  const router = useRouter();
  const taps = useRef<number[]>([]);
  // Five taps on the ornament within four seconds opens the admin, or sign in if there is no session.
  const knock = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter(t => now - t < 4000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      getApi().getSession().then(() => router.push("/dashboard"), () => router.push("/login"));
    }
  };

  const sections = (config.sections ?? DEFAULT_SECTIONS).filter(s => !s.hidden);
  const posts = sections.filter(s => kindOf(s.id) === "post").map(entry);
  const notes = sections.filter(s => kindOf(s.id) === "note").map(entry);
  const links = config.show_bookmarks ? pick(data.links, config.selected_bookmark_ids) : [];
  const projects = config.show_projects ? pick(data.projects, config.selected_project_ids) : [];
  const collections = config.show_collections ? pick(data.collections, config.selected_collection_ids) : [];
  const own = config.links ?? [];
  const photos = data.files.filter(f => placeOf(f) === "photos");
  const files = data.files.filter(f => placeOf(f) === "files");

  const content: Record<BlockId, React.ReactNode> = {
    ...extraBlocks(config, data),
    posts: posts.length ? <Posts items={posts} /> : null,
    links: links.length ? <Index items={links.map(l => ({ id: l.id, url: l.url, title: l.title, note: l.description }))} /> : null,
    elsewhere: own.length ? <Index items={own} /> : null,
    projects: projects.length ? <Spreads items={projects.map(p => ({ id: p.id, title: p.title, url: p.url || undefined, note: p.description }))} /> : null,
    collections: collections.length ? <Shelf items={collections} /> : null,
    notes: notes.length ? <Notes items={notes} /> : null,
    photos: photos.length ? <Photos files={photos} /> : null,
    files: files.length ? <Files files={files} /> : null,
  };
  const shown = blockOrder(config.order).filter(id => !config.hidden_blocks?.includes(id) && content[id]);

  return <div className={"hm " + (paper ? "pc " : "") + book.variable}>
    <div className="hm-ribbon" aria-hidden="true" />

    {paper ? <div className="hm-front">
      <div className="hm-title">
        <h1>{config.title}</h1>
        <p>{config.description}</p>
        <div className="pc-actions">
          {shown[0] && <a href={"#" + shown[0]}>Start reading</a>}
          <button type="button" aria-label="Ornament" onClick={knock}>❦</button>
        </div>
      </div>
      <Scene />
    </div> : <div className="hm-front">
      <div className="hm-scene" aria-hidden="true"><i className="sky" /><i className="clouds" /><i className="hills" /><i className="trees" /></div>
      <div className="hm-title">
        <h1>{config.title}</h1>
        <p>{config.description}</p>
        <button type="button" aria-label="Ornament" onClick={knock}>❦</button>
      </div>
    </div>}

    {shown.length > 1 && <nav className="hm-contents" aria-label="Contents">
      {shown.map(id => <a key={id} href={"#" + id}>{blockLabel(id)}</a>)}
    </nav>}

    {shown.map(id => <section key={id} id={id} className="hm-chapter" aria-labelledby={id + "-h"}>
      <h2 id={id + "-h"}>{blockLabel(id)}</h2>
      <div>{content[id]}</div>
    </section>)}

    <nav className="hm-end" aria-label="More pages">
      {[["/writing", "Writing"], ["/photographs", "Gallery"], ["/work", "Projects"], ["/shared", "Shared"], ["/about", "About"]].map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
    </nav>
    <div className="hm-land" aria-hidden="true" />
  </div>;
}
