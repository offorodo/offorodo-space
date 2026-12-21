import { notFound } from "next/navigation";
import { NAV } from "@/lib/nav";

const sections = NAV.filter((n) => n.href !== "/");
export const dynamicParams = false;
export const generateStaticParams = () => sections.map((n) => ({ section: n.href.slice(1) }));

export default async function Placeholder({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = sections.find((n) => n.href === `/${section}`);
  if (!item) notFound();
  return <><h1>{item.label}</h1><p className="muted">Not built yet. This section arrives in its own session.</p></>;
}
