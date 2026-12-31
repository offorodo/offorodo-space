import { publicRead } from "@/lib/publicRead";
import { placeOf, type LibraryFile } from "@/lib/library";
import { splitBody, DEFAULT_SECTIONS } from "@/lib/sections";
import type { Bookmark, Collection, HomepageConfig, Project } from "@/lib/api/types";
import { Photos, Files } from "../Published";

export const metadata = { title: "Shared", description: "Notes, links, projects, pictures, sound and video.", alternates: { canonical: "https://offorodo-space.vercel.app/shared" } };
export const dynamic = "force-dynamic";

export default async function Shared() {
  const [config, links, projects, collections, files, reading] = await Promise.all([
    publicRead<HomepageConfig | null>("homepage", null),
    publicRead<Bookmark[]>("bookmarks", []),
    publicRead<Project[]>("projects", []),
    publicRead<Collection[]>("collections", []),
    publicRead<LibraryFile[]>("library", []),
    publicRead<{ id: string; title: string; url: string; description: string }[]>("reading", []),
  ]);
  const writing = (config?.sections ?? DEFAULT_SECTIONS).filter((s) => !s.hidden);
  const own = config?.links ?? [];
  const photos = files.filter((f) => placeOf(f) === "photos");
  const rest = files.filter((f) => placeOf(f) === "files");
  const link = (id: string, title: string, url: string | undefined, note: string) => <article key={id} id={id}>
    <h3>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{title}</a> : title}</h3>
    {note && <p>{note}</p>}
  </article>;
  const parts = ([
    ["writing", "Writing and notes", writing.map((s) => link(s.id, s.heading, `/writing#${s.id}`, splitBody(s.body).text.slice(0, 160)))],
    ["projects", "Projects", projects.map((p) => link(p.id, p.title, p.url || undefined, p.description))],
    ["links", "Links", [...links.map((l) => link(l.id, l.title, l.url, l.description)), ...own.map((l) => link(l.id, l.title, l.url, l.note))]],
    ["reading", "Reading", reading.map((r) => link(r.id, r.title, r.url, r.description))],
    ["collections", "Collections", collections.map((c) => link(c.id, c.title, undefined, c.description))],
    ["pictures", "Pictures", photos.length ? [<Photos key="p" files={photos} />] : []],
    ["files", "Sound, video and files", rest.length ? [<Files key="f" files={rest} />] : []],
  ] as const).filter(([, , items]) => items.length);

  return <section className="leaf">
    <h1>Shared</h1>
    {!parts.length && <p>Nothing is published here yet.</p>}
    {parts.length > 1 && <nav aria-label="Kinds">{parts.map(([id, label]) => <a key={id} href={"#" + id}>{label}</a>)}</nav>}
    {parts.map(([id, label, items]) => <section key={id} id={id}><h2>{label}</h2>{items}</section>)}
  </section>;
}
