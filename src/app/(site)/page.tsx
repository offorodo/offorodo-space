import type { Metadata } from "next";
import HomeClient from "./HomeClient";
import SpaceHome from "./space/SpaceHome";
import PersonalHome from "./personal/PersonalHome";
import PaintedHome from "./painted/PaintedHome";
import type { Bookmark, Collection, HomepageConfig, Project } from "@/lib/api/types";
import { DEFAULT_SECTIONS } from "@/lib/sections";
import { publicRead } from "@/lib/publicRead";
import type { LibraryFile } from "@/lib/library";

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

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  // ?preview=classic|painted|paper|space|personal shows a layout without changing what visitors see.
  const { preview } = await searchParams;
  const [theme, settings, links, projects, collections, files] = await Promise.all([
    publicRead<{ base: string; css: string } | null>("theme", null),
    publicRead<HomepageConfig | null>("homepage", null),
    publicRead<Bookmark[]>("bookmarks", []),
    publicRead<Project[]>("projects", []),
    publicRead<Collection[]>("collections", []),
    publicRead<LibraryFile[]>("library", []),
  ]);
  const config = settings ? { ...fallback, ...settings } : fallback;
  const base = preview ?? theme?.base;
    return <>
    {!preview && theme?.css ? <style>{theme.css}</style> : null}
    {base === "personal" ? <PersonalHome config={config} data={{ links, projects, collections, files }} />
      : base === "space" ? <SpaceHome config={config} />
      : base === "painted" || base === "paper"
      ? <PaintedHome paper={base === "paper"} config={config} data={{ links, projects, collections, files }} />
      : <HomeClient config={config} data={{ links, projects, collections, files }} />}
  </>;
}
