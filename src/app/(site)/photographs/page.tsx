import { readdirSync } from "node:fs";
import { join } from "node:path";
export const metadata = { title: "Gallery", alternates: { canonical: "https://offorodo-space.vercel.app/photographs" } };

export default function Gallery() {
  const files = readdirSync(join(process.cwd(), "public/photographs")).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)).sort();
  return (
    <section className="leaf">
      <h1>Gallery</h1>
      {files.length === 0 && <p>No photographs have been hung yet.</p>}
      <div className="plates">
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
