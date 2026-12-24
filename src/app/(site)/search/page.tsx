import { Search } from "./Search";
import { publicProjects } from "@/lib/publicProjects";
export const metadata = { title: "Search", robots: { index: false, follow: true }, alternates: { canonical: "https://offorodo-space.vercel.app/search" } };
export const dynamic = "force-dynamic";
export default async function Page() {
  const projects = await publicProjects();
  return <section className="leaf"><h1>Search</h1><Search projects={projects} /></section>;
}
