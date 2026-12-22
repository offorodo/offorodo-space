import { notFound } from "next/navigation";
import { NAV } from "@/lib/nav";
import { NotesPanel } from "@/components/NotesPanel";

const sections = NAV.filter((n) => n.href !== "/dashboard");
export const dynamicParams = false;
export const generateStaticParams = () => sections.map((n) => ({ section: n.href.slice(1) }));

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = sections.find((n) => n.href === `/${section}`);
  if (!item) notFound();
  if (section === "notes") return <NotesPanel />;
  return <><h1>{item.label}</h1><p className="muted">This section is not connected yet.</p></>;
}
