import { Search, type Entry } from "./Search";
import { publicRead } from "@/lib/publicRead";
import { splitBody } from "@/lib/sections";
import { placeOf, type LibraryFile } from "@/lib/library";
import type { Bookmark, Collection, HomepageConfig, Project } from "@/lib/api/types";

export const metadata = { title: "Search", robots: { index: false, follow: true }, alternates: { canonical: "https://offorodo-space.vercel.app/search" } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const [config, projects, links, collections, files] = await Promise.all([
    publicRead<HomepageConfig | null>("homepage", null),
    publicRead<Project[]>("projects", []),
    publicRead<Bookmark[]>("bookmarks", []),
    publicRead<Collection[]>("collections", []),
    publicRead<LibraryFile[]>("library", []),
  ]);
  const entries: Entry[] = [
    ...(config?.sections ?? []).filter((s) => !s.hidden).map((s) => ({ id: s.id, name: s.heading, text: splitBody(s.body).text, href: `/writing#${s.id}` })),
    ...projects.map((p) => ({ id: p.id, name: p.title, text: p.description, href: p.url || "/work" })),
    ...[...links, ...(config?.links ?? [])].map((l) => ({ id: l.id, name: l.title, text: "description" in l ? l.description : l.note, href: l.url })),
    ...collections.map((c) => ({ id: c.id, name: c.title, text: c.description, href: `/shared#${c.id}` })),
    ...files.map((f) => ({ id: f.id, name: f.name, text: f.description, href: placeOf(f) === "photos" ? "/shared#pictures" : "/shared#files" })),
  ];
  return <section className="leaf"><h1>Search</h1><Search entries={entries} /></section>;
}
