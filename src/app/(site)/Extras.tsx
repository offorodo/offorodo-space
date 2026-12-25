import type { Bookmark, Collection, HomepageConfig, Project } from "@/lib/api/types";
import { placeOf, type LibraryFile } from "@/lib/library";
import { kindOf } from "@/lib/sections";
import { latest } from "@/lib/latest";
import "./extras.css";

type Data = { links: Bookmark[]; projects: Project[]; collections: Collection[]; files: LibraryFile[] };

/** The smaller homepage sections, shared by every layout. A null block is left off the page. */
export function extraBlocks(config: HomepageConfig, data: Data) {
  const more = config.extras ?? {};
  const sections = (config.sections ?? []).filter((s) => !s.hidden);
  const recent = latest(data);
  const counts = ([
    ["Posts", sections.filter((s) => kindOf(s.id) === "post").length, "/writing"],
    ["Notes", sections.filter((s) => kindOf(s.id) === "note").length, "/writing"],
    ["Projects", data.projects.length, "/work"],
    ["Links", data.links.length, "/shared#links"],
    ["Pictures", data.files.filter((f) => placeOf(f) === "photos").length, "/shared#pictures"],
    ["Files", data.files.filter((f) => placeOf(f) === "files").length, "/shared#files"],
  ] as const).filter(([, n]) => n > 0);
  const interests = (more.interests ?? []).filter((x) => x.trim());

  return {
    now: more.now ? <p className="x-now">{more.now}</p> : null,
    latest: recent.length ? <ul className="x-latest">{recent.map((r) => <li key={r.id}>
      <a href={r.href} target="_blank" rel="noreferrer"><small>{r.kind}</small><strong>{r.title}</strong></a>
    </li>)}</ul> : null,
    quote: more.quote ? <figure className="x-quote"><blockquote>{more.quote}</blockquote>{more.quote_by && <figcaption>{more.quote_by}</figcaption>}</figure> : null,
    timeline: more.timeline?.length ? <ol className="x-time">{more.timeline.map((t) => <li key={t.id}>
      <small>{t.when}</small><strong>{t.title}</strong>{t.note && <span>{t.note}</span>}
    </li>)}</ol> : null,
    interests: interests.length ? <ul className="x-tags">{interests.map((x, i) => <li key={i}>{x}</li>)}</ul> : null,
    glance: counts.length ? <ul className="x-glance">{counts.map(([label, n, href]) => <li key={label}><a href={href}><strong>{n}</strong><span>{label}</span></a></li>)}</ul> : null,
    contact: more.contact || more.email ? <div className="x-hello">
      {more.contact && <p>{more.contact}</p>}
      {more.email && <a href={`mailto:${more.email}`}>{more.email}</a>}
    </div> : null,
  };
}
