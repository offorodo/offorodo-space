import Link from "next/link";
import { connection } from "next/server";
import { Reveal } from "./Reveal";
import { LinkCard } from "./LinkCard";
import "./home.css";
import { DEFAULT_SECTIONS, kindOf, splitBody, type EntryKind } from "@/lib/sections";
import type { HomepageConfig, Bookmark, Project, Section } from "@/lib/api/types";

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
  return <section className="h-part" id={id} aria-labelledby={`${id}-h`}>
    <Reveal className="h-rubric"><h2 id={`${id}-h`}>{title}</h2></Reveal>
    <div className="h-body">{children}</div>
  </section>;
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

  return <div className="h">
    <div className="h-hero">
      <time dateTime={new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now)}>{date}</time>
      <h1>{config.title}</h1>
      <p>{config.description}</p>
      {contents.length > 0 && <nav aria-label="On this page">{contents.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>}
    </div>

    {failed && <p className="h-notice" role="status">Part of this page could not be loaded. Refresh to try again.</p>}

    {journal.length > 0 && <Part id="journal" title="Journal">
      {journal.map(s => <Reveal key={s.id}><Entry item={s} /></Reveal>)}
    </Part>}

    {work.length > 0 && <Part id="work" title="Selected work">
      <div className="h-grid h-work">{work.map((p, i) => <Reveal key={p.id} delay={(i % 2) * 90}>
        <LinkCard url={p.url} title={p.title} description={p.description} category={p.category} image={p.preview_url} source={p.repository_url} screenshot />
      </Reveal>)}</div>
    </Part>}

    {links.length > 0 && <Part id="links" title="Links and bookmarks">
      {shelves.map(shelf => <div className="h-shelf" key={shelf.name}>
        {shelves.length > 1 && <Reveal><h3 className="h-shelf-name">{shelf.name}</h3></Reveal>}
        <div className="h-grid">{shelf.items.map((l, i) => <Reveal key={l.id} delay={(i % 2) * 90}>
          <LinkCard url={l.url} title={l.title} description={l.description} />
        </Reveal>)}</div>
      </div>)}
    </Part>}

    {reading.length > 0 && <Part id="reading" title="Reading and exploring">
      <ul className="h-reading">{reading.map((s, i) => <li key={s.id}><Reveal delay={(i % 2) * 90}><Entry item={s} limit={220} /></Reveal></li>)}</ul>
    </Part>}

    {notes.length > 0 && <Part id="notes" title="Notes">
      <div className="h-notes">{notes.map(s => <Reveal key={s.id}><Entry item={s} limit={320} /></Reveal>)}</div>
    </Part>}

    <Reveal className="h-end">
      {closing.map(s => <Entry key={s.id} item={s} />)}
      <span className="h-orn" aria-hidden="true">❦</span>
      <nav aria-label="More pages">{[["/writing", "Writing"], ["/photographs", "Gallery"], ["/work", "All projects"], ["/about", "About"]].map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}</nav>
    </Reveal>
  </div>;
}
