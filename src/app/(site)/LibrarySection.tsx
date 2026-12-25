import { Preview } from "@/components/LibraryPanel";
import { publicRead } from "@/lib/publicRead";
import type { LibraryFile } from "@/lib/library";
import "./library.css";

export default async function LibrarySection() {
  const files = await publicRead<LibraryFile[]>("library", []);
  return files.length ? <section className="pub-lib">
    <h2>Library</h2>
    <div>{files.map((f) => <figure key={f.id}>
      <Preview url={`/blob/files/${f.id}`} mime={f.mime} name={f.name} />
      <figcaption>{f.name}{f.description && ` · ${f.description}`} · <a href={`/blob/files/${f.id}?download`}>Download</a></figcaption>
    </figure>)}</div>
  </section> : null;
}
