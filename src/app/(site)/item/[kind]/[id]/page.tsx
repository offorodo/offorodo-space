import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/Markdown";
import { publicRead } from "@/lib/publicRead";
import type { LibraryFile } from "@/lib/library";
import type { Bookmark, Collection, HomepageConfig, Project } from "@/lib/api/types";
import { excerpt, fromCollections, fromFiles, fromLinks, fromOwn, fromProjects, fromSections, host, type Item } from "../../../personal/items";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ kind: string; id: string }> };

/** Looks only in the public lists, so a private or unpublished id is simply not found. */
const find = cache(async (kind: string, id: string): Promise<Item | undefined> => {
  const config = () => publicRead<HomepageConfig | null>("homepage", null);
  const sources: Record<string, () => Promise<Item[]>> = {
    writing: async () => fromSections(await config()),
    links: async () => [...fromLinks(await publicRead<Bookmark[]>("bookmarks", [])), ...fromOwn(await config())],
    projects: async () => fromProjects(await publicRead<Project[]>("projects", [])),
    collections: async () => fromCollections(await publicRead<Collection[]>("collections", [])),
    files: async () => fromFiles(await publicRead<LibraryFile[]>("library", [])),
  };
  if (!Object.hasOwn(sources, kind)) return undefined;
  return (await sources[kind]()).find((item) => item.id === decodeURIComponent(id));
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind, id } = await params;
  const item = await find(kind, id);
  return item ? { title: item.title, description: excerpt(item.text, 155) || undefined } : { title: "Not found" };
}

export default async function Page({ params }: Props) {
  const { kind, id } = await params;
  const item = await find(kind, id);
  if (!item) notFound();
  const { file } = item;
  const src = file ? `/blob/files/${file.id}` : "";

  return <div className="ps">
    <article className="ps-read">
      <Link className="ps-back" href="/">← Home</Link>
      <p className="ps-kicker">{item.kind === "writing" ? (item.note ? "Note" : "Article") : item.kind.replace(/s$/, "")}</p>
      <h1>{item.title}</h1>
      {item.image && <img src={item.image} alt="" />}
      {file && /^image\/(png|jpeg|gif|webp|avif)$/.test(file.mime) && <img src={src} alt={item.text || item.title} />}
      {file?.mime.startsWith("audio/") && <audio controls preload="none" src={src} />}
      {file?.mime.startsWith("video/") && <video controls preload="metadata" src={src} />}
      {item.text && <div className="ps-prose"><Markdown source={item.text} /></div>}
      <p className="ps-actions">
        {item.url && <a href={item.url} target="_blank" rel="noopener noreferrer">Visit {host(item.url)} ↗</a>}
        {file && /^(application\/pdf|text\/(plain|markdown))$/.test(file.mime) && <a href={src} target="_blank" rel="noopener">Read</a>}
        {file && <a href={`${src}?download`}>Download</a>}
      </p>
    </article>
  </div>;
}
