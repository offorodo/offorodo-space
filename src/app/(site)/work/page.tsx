import { publicProjects } from "@/lib/publicProjects";

export const metadata = { title: "Projects", alternates: { canonical: "https://offorodo-space.vercel.app/work" } };
export const dynamic = "force-dynamic";

export default async function Work() {
  const projects = await publicProjects();
  return (
    <section className="leaf">
      <h1>Projects</h1>
      {!projects.length && <p>Nothing is published here yet.</p>}
      {projects.map((p) => (
        <article key={p.id}>
          <h2><a href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a></h2>
          <p>{p.description}</p>
        </article>
      ))}
    </section>
  );
}
