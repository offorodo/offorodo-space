import { notFound } from "next/navigation";
import { NAV } from "@/lib/nav";
import { SettingsPanel } from "@/components/SettingsPanel";
import { NotesPanel } from "@/components/NotesPanel";
import { ProjectsPanel } from "@/components/ProjectsPanel";
import { BookmarksPanel } from "@/components/BookmarksPanel";
import { CollectionsPanel } from "@/components/CollectionsPanel";
import { HomepagePanel } from "@/components/HomepagePanel";

const sections = NAV.filter((n) => n.href !== "/dashboard");
export const dynamicParams = false;
export const generateStaticParams = () => sections.map((n) => ({ section: n.href.slice(1) }));



export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = sections.find((n) => n.href === `/${section}`);
  if (!item) notFound();
  if (section === "notes") return <NotesPanel />;
  if (section === "settings") return <SettingsPanel />;
  if (section === "projects") return <ProjectsPanel />;
  if (section === "bookmarks") return <BookmarksPanel />;
  if (section === "collections") return <CollectionsPanel />;
  if (section === "homepage") return <HomepagePanel />;
  return <><h1>{item.label}</h1><p className="muted">Not available yet: the Offorodo Space API has no endpoints for this section.</p></>;
}
