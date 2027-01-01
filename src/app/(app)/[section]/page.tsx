import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NAV } from "@/lib/nav";
import { SettingsPanel } from "@/components/SettingsPanel";
import { NotesPanel } from "@/components/NotesPanel";
import { ProjectsPanel } from "@/components/ProjectsPanel";
import { BookmarksPanel } from "@/components/BookmarksPanel";
import { CollectionsPanel } from "@/components/CollectionsPanel";
import { ControlCenter } from "@/components/infra/ControlCenter";
import { ThemesPanel } from "@/components/ThemesPanel";
import { ReadingPanel } from "@/components/ReadingPanel";
import { LibraryPanel } from "@/components/LibraryPanel";
import { TrashPanel } from "@/components/TrashPanel";
import { AdminPanel } from "@/components/AdminPanel";

const sections = NAV.filter((n) => n.href !== "/dashboard");
export const dynamicParams = false;
export const generateStaticParams = () => sections.map((n) => ({ section: n.href.slice(1) }));

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return { title: `${NAV.find((n) => n.href === `/${section}`)?.label ?? "Not found"} · Offorodo Space` };
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === "notes") return <NotesPanel />;
  if (section === "settings") return <SettingsPanel />;
  if (section === "projects") return <Suspense fallback={<p className="muted">Loading projects…</p>}><ProjectsPanel /></Suspense>;
  if (section === "bookmarks") return <BookmarksPanel />;
  if (section === "collections") return <CollectionsPanel />;
  if (section === "admin") return <Suspense><AdminPanel /></Suspense>;
  if (section === "themes") return <ThemesPanel />;
  if (section === "reading") return <ReadingPanel />;
  if (section === "library") return <LibraryPanel />;
  if (section === "trash") return <TrashPanel />;
  if (section === "infrastructure") return <Suspense><ControlCenter /></Suspense>;
  notFound();
}
