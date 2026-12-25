import { publicRead } from "@/lib/publicRead";
import { splitBody } from "@/lib/sections";
import type { HomepageConfig } from "@/lib/api/types";

export const metadata = { title: "Writing and notes", alternates: { canonical: "https://offorodo-space.vercel.app/writing" } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const config = await publicRead<HomepageConfig | null>("homepage", null);
  const entries = (config?.sections ?? []).filter((s) => !s.hidden);
  return <section className="leaf">
    <h1>Writing and notes</h1>
    {!entries.length && <p>Nothing has been published here yet. The first essay is still on the desk.</p>}
    {entries.map((s) => <article key={s.id} id={s.id}><h2>{s.heading}</h2><p>{splitBody(s.body).text}</p></article>)}
  </section>;
}
