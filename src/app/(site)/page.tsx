import type { Metadata } from "next";
import HomeClient from "./HomeClient";
import type { Bookmark, Collection, HomepageConfig, Project } from "@/lib/api/types";
import { DEFAULT_SECTIONS } from "@/lib/sections";

const SITE_URL = "https://offorodo-space.vercel.app";
const fallback: HomepageConfig = {
  title: "A place for things worth keeping",
  description: "Posts, links and notes, gathered with care.",
  sections: DEFAULT_SECTIONS,
  links: [],
  order: [],
  hidden_blocks: [],
  show_projects: false,
  show_bookmarks: false,
  show_collections: false,
  selected_project_ids: [],
  selected_bookmark_ids: [],
  selected_collection_ids: [],
};

export const metadata: Metadata = {
  title: "Offorodo Space — A personal commonplace book",
  description: "A personal space for projects, writing, links, notes, and things worth keeping.",
  alternates: { canonical: SITE_URL },
};

async function publicRead<T>(path: string, empty: T): Promise<T> {
  const origin = process.env.API_ORIGIN?.replace(/\/$/, "");
  if (!origin) return empty;
  try {
    const response = await fetch(`${origin}/api/v1/public/${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return empty;
    const payload = await response.json() as { data?: T };
    return payload.data ?? empty;
  } catch {
    return empty;
  }
}

export default async function Home() {
  const [settings, links, projects, collections] = await Promise.all([
    publicRead<HomepageConfig | null>("homepage", null),
    publicRead<Bookmark[]>("bookmarks", []),
    publicRead<Project[]>("projects", []),
    publicRead<Collection[]>("collections", []),
  ]);
  const config = settings ? { ...fallback, ...settings } : fallback;
  return <HomeClient config={config} data={{ links, projects, collections }} />;
}
