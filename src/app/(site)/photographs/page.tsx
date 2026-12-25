import { readdirSync } from "node:fs";
import { join } from "node:path";
import { publicRead } from "@/lib/publicRead";
import { placeOf, type LibraryFile } from "@/lib/library";
export const metadata = { title: "Gallery", alternates: { canonical: "https://offorodo-space.vercel.app/photographs" } };

export default async function Gallery() {
  const published = (await publicRead<LibraryFile[]>("library", [])).filter((f) => placeOf(f) === "photos");
  const files = readdirSync(join(process.cwd(), "public/photographs")).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)).sort();
  return (
    <section className="leaf">
      <h1>Gallery</h1>
      {files.length + published.length === 0 && <p>No photographs have been hung yet.</p>}
      <div className="plates">
        {published.map((f) => (
          <figure key={f.id}>
            <img src={`/blob/files/${f.id}`} alt={f.description || f.name} loading="lazy" />
            <figcaption>{f.description || f.name.replace(/\.\w+$/, "")}</figcaption>
          </figure>
        ))}
        {files.map((f) => {
          const caption = f.replace(/\.\w+$/, "").replace(/[-_]+/g, " ");
          return (
            <figure key={f}>
              <img src={`/photographs/${encodeURIComponent(f)}`} alt={caption} loading="lazy" />
              <figcaption>{caption}</figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
