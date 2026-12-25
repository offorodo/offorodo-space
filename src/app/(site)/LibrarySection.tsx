import { Preview } from "@/components/LibraryPanel";
import { publicRead } from "@/lib/publicRead";
import type { LibraryFile } from "@/lib/library";

export default async function LibrarySection() {
  const files = await publicRead<LibraryFile[]>("library", []);
  return files.length ? <section style={{ maxWidth: 720, margin: "3rem auto", padding: "0 1.25rem" }}>
    <h2>Library</h2>
    {files.map((f) => <article key={f.id}>
      <h3>{f.name}</h3>{f.description && <p>{f.description}</p>}
      <Preview url={`/blob/files/${f.id}`} mime={f.mime} name={f.name} />
      <a href={`/blob/files/${f.id}?download`}>Download</a>
    </article>)}
  </section> : null;
}
