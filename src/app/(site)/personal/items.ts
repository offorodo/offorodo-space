import { kindOf, splitBody } from "@/lib/sections";
import type { LibraryFile } from "@/lib/library";
import type { Bookmark, Collection, HomepageConfig, Project } from "@/lib/api/types";

export type Data = { links: Bookmark[]; projects: Project[]; collections: Collection[]; files: LibraryFile[] };
export type Kind = "writing" | "links" | "projects" | "collections" | "files";
export type Item = { id: string; kind: Kind; title: string; text: string; url?: string; image?: string; file?: LibraryFile; note?: boolean };

/** Only web addresses become links. */
const web = (url?: string) => url && /^https?:\/\//i.test(url) ? url : undefined;
export const host = (url?: string) => { try { return url ? new URL(url).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };
export const itemHref = (i: Item) => `/item/${i.kind}/${encodeURIComponent(i.id)}`;
export const excerpt = (text: string, max = 180) => {
  const plain = text.replace(/[#*`>]/g, "").replace(/\s+/g, " ").trim();
  return plain.length > max ? plain.slice(0, max).replace(/\s+\S*$/, "") + "…" : plain;
};

/* These shape what the public API already returned. Nothing here reads private data. */
export const fromSections = (config: HomepageConfig | null): Item[] => (config?.sections ?? []).filter((s) => !s.hidden).map((s) => {
  const { image, text } = splitBody(s.body);
  return { id: s.id, kind: "writing", title: s.heading, text, image: image.startsWith("https://") ? image : undefined, note: kindOf(s.id) === "note" };
});
export const fromLinks = (links: Bookmark[]): Item[] => links.map((l) => ({ id: l.id, kind: "links", title: l.title, text: l.description, url: web(l.url) }));
export const fromOwn = (config: HomepageConfig | null): Item[] => (config?.links ?? []).map((l) => ({ id: l.id, kind: "links", title: l.title, text: l.note, url: web(l.url) }));
export const fromProjects = (projects: Project[]): Item[] => projects.map((p) => ({ id: p.id, kind: "projects", title: p.title, text: p.description, url: web(p.url) }));
export const fromCollections = (all: Collection[]): Item[] => all.map((c) => ({ id: c.id, kind: "collections", title: c.title, text: c.description }));
export const fromFiles = (files: LibraryFile[]): Item[] => files.map((f) => ({ id: f.id, kind: "files", title: f.name, text: f.description, file: f }));
