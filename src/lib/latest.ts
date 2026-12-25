import type { Bookmark, Project } from "./api/types";
import type { LibraryFile } from "./library";

type Dated = LibraryFile & { created_at?: string };

/** The newest public projects, links and files, most recent first. */
export function latest({ projects, links, files }: { projects: Project[]; links: Bookmark[]; files: Dated[] }, count = 6) {
  return [
    ...projects.map((p) => ({ id: p.id, kind: "Project", title: p.title, href: p.url || "/work", at: p.updated_at ?? "" })),
    ...links.map((l) => ({ id: l.id, kind: "Link", title: l.title, href: l.url, at: l.updated_at ?? "" })),
    ...files.map((f) => ({ id: f.id, kind: f.mime.startsWith("audio/") ? "Audio" : f.mime.startsWith("video/") ? "Video" : f.mime.startsWith("image/") ? "Picture" : "File", title: f.name, href: `/blob/files/${f.id}`, at: f.created_at ?? "" })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, count);
}
