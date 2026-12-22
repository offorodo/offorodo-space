import { WORK } from "@/lib/work";
export const metadata = { title: "Projects" };
export default function Work() {
  return (
    <section className="leaf">
      <h1>Projects</h1>
      {WORK.map((w) => (
        <article key={w.name}>
          <h2><a href={w.url} target="_blank" rel="noopener noreferrer">{w.name}</a></h2>
          <p>{w.text}</p>
        </article>
      ))}
    </section>
  );
}
