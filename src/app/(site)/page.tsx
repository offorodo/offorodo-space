import Link from "next/link";
import { Bodoni_Moda } from "next/font/google";
import { connection } from "next/server";
import { Reveal } from "./Reveal";
import { LinkCard } from "./LinkCard";
import { Engraving } from "./Engraving";
import "./home.css";
import { DEFAULT_SECTIONS, kindOf, splitBody, type EntryKind } from "@/lib/sections";
import type { HomepageConfig, Bookmark, Project, Section } from "@/lib/api/types";

const display = Bodoni_Moda({ subsets: ["latin"], style: ["normal", "italic"], variable: "--mast" });

/** The dateline follows the journal's own clock, not the server's. */
const TIME_ZONE = "Asia/Kathmandu";

type Config = Pick<HomepageConfig, "title" | "description" | "sections"> & Partial<HomepageConfig>;
const fallback: Config = { title: "A place for things worth keeping", description: "Projects, notes and ideas, gathered with care." };

/** Undefined means the read failed, which is different from there being nothing. */
async function read<T>(path: string): Promise<T | undefined> {
  const api = process.env.API_ORIGIN?.replace(/\/$/, "");
  if (!api) return undefined;
  try {
    const res = await fetch(`${api}/api/v1/public/${path}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    return res.ok ? ((await res.json()) as { data: T }).data : undefined;
  } catch { return undefined; }
}

/** The featured items in the owner's order. */
const pick = <T extends { id: string }>(items: T[], ids: string[] | undefined) => ids?.flatMap(id => items.filter(i => i.id === id)) ?? [];

function Words({ text, limit }: { text: string; limit: number }) {
  if (text.length <= limit + 40) return <p className="h-text">{text}</p>;
  const cut = text.lastIndexOf(" ", limit);
  const at = cut > 0 ? cut : limit;
  // The rest sits inside <details>, so opening it continues the passage without repeating it.
  return <div className="h-more">
    <p className="h-text">{text.slice(0, at)}</p>
    <details><summary>Read on</summary><p className="h-text">{text.slice(at).trimStart()}</p></details>
  </div>;
}

function Entry({ item, limit = 520 }: { item: Section; limit?: number }) {
  const { image, text } = splitBody(item.body);
  return <article className="h-entry">
    <h3>{item.heading}</h3>
    {image.startsWith("https://") && <img src={image} alt="" loading="lazy" decoding="async" />}
    <Words text={text} limit={limit} />
  </article>;
}

function Part({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section className="n-part" id={id} aria-labelledby={`${id}-h`}>
    <Reveal><h2 id={`${id}-h`}>{title}</h2></Reveal>
    {children}
  </section>;
}

function Work({ project: p }: { project: Project }) {
  return <LinkCard url={p.url} title={p.title} description={p.description} category={p.category} image={p.preview_url} source={p.repository_url} screenshot />;
}

export default async function Home() {
  await connection();
  const [settings, bookmarks, projects] = await Promise.all([
    read<Config | null>("homepage"), read<Bookmark[]>("bookmarks"), read<Project[]>("projects"),
  ]);
  const config: Config = { ...fallback, ...settings };
  const failed = settings === undefined || bookmarks === undefined || projects === undefined;

  const sections = (config.sections ?? DEFAULT_SECTIONS).filter(s => !s.hidden);
  const of = (kind: EntryKind) => sections.filter(s => kindOf(s.id) === kind);
  const journal = of("post"), reading = of("reading"), notes = of("note"), closing = of("closing");
  const work = config.show_projects ? pick(projects ?? [], config.selected_project_ids) : [];
  // Settings saved before links could be chosen have no list: show every public link.
  const links = !config.show_bookmarks ? [] : config.selected_bookmark_ids ? pick(bookmarks ?? [], config.selected_bookmark_ids) : bookmarks ?? [];
  // Shelves appear in the order of their first link.
  const shelves = [...new Set(links.map(l => l.category || "General"))].map(name => ({ name, items: links.filter(l => (l.category || "General") === name) }));

  const contents = [
    ["journal", "Journal", journal.length], ["work", "Selected work", work.length], ["links", "Links", links.length],
    ["reading", "Reading", reading.length], ["notes", "Notes", notes.length],
  ].filter(([, , count]) => count) as [string, string, number][];

  const now = new Date();
  const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE }).format(now);
  const [lead, ...briefs] = journal;
  const [feature, ...others] = work;
  const side = others.slice(0, 2), more = others.slice(2);

  return <div className={`n ${display.variable}`}>
    <div className="n-mast">
      <p className="n-name">Offorodo Space</p>
      <div className="n-dateline">
        <span>A personal journal</span>
        <time dateTime={new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now)}>{date}</time>
      </div>
    </div>

    <div className="n-front">
      <div className="n-welcome">
        <h1>{config.title}</h1>
        <p className="n-standfirst">{config.description}</p>
        {contents.length > 0 && <nav aria-label="In this issue">
          <span>In this issue</span>
          {contents.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>}
      </div>
      <div className="n-lead" id={lead ? "journal" : undefined}>
        <Engraving />
        {lead && <Entry item={lead} limit={700} />}
      </div>
      {briefs.length > 0 && <div className="n-briefs">
        <h2>From the journal</h2>
        {briefs.map(s => <Entry key={s.id} item={s} limit={200} />)}
      </div>}
    </div>

    {failed && <p className="n-notice" role="status">Part of this page could not be loaded. Refresh to try again.</p>}

    {feature && <Part id="work" title="Selected work">
      <div className={side.length ? "n-features" : "n-features solo"}>
        <Reveal className="n-feature"><Work project={feature} /></Reveal>
        {side.length > 0 && <div className="n-rail">{side.map((p, i) => <Reveal key={p.id} delay={i * 90}><Work project={p} /></Reveal>)}</div>}
      </div>
      {more.length > 0 && <div className="n-cols n-more">{more.map((p, i) => <Reveal key={p.id} delay={(i % 3) * 80}><Work project={p} /></Reveal>)}</div>}
    </Part>}

    {links.length > 0 && <Part id="links" title="Links and bookmarks">
      <div className="n-index">{shelves.map(shelf => <div key={shelf.name} className="n-shelf">
        {shelves.length > 1 && <h3 className="n-shelf-name">{shelf.name}</h3>}
        {shelf.items.map(l => <Reveal key={l.id}><LinkCard url={l.url} title={l.title} description={l.description} /></Reveal>)}
      </div>)}</div>
    </Part>}

    {reading.length > 0 && <Part id="reading" title="Reading and exploring">
      <ul className="n-cols">{reading.map((s, i) => <li key={s.id}><Reveal delay={(i % 3) * 80}><Entry item={s} limit={220} /></Reveal></li>)}</ul>
    </Part>}

    {notes.length > 0 && <Part id="notes" title="Notes">
      <div className="n-cols n-notes">{notes.map((s, i) => <Reveal key={s.id} delay={(i % 3) * 80}><Entry item={s} limit={320} /></Reveal>)}</div>
    </Part>}

    <Reveal className="n-end">
      {closing.map(s => <Entry key={s.id} item={s} />)}
      <nav aria-label="More pages">{[["/writing", "Writing"], ["/photographs", "Gallery"], ["/work", "All projects"], ["/about", "About"]].map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}</nav>
    </Reveal>
  </div>;
}
