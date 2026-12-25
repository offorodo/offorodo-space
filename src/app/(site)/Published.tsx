import type { LibraryFile } from "@/lib/library";
import "./library.css";

const url = (f: LibraryFile) => `/blob/files/${f.id}`;

/** Published pictures, as a grid. */
export const Photos = ({ files }: { files: LibraryFile[] }) => <div className="pub-photos">
  {files.map((f) => <figure key={f.id}>
    <a href={url(f)} target="_blank" rel="noopener"><img src={url(f)} alt={f.description || f.name} loading="lazy" decoding="async" /></a>
    <figcaption>{f.description || f.name} · <a href={`${url(f)}?download`}>Download</a></figcaption>
  </figure>)}
</div>;

/** Everything else, as a list with players for sound and video. */
export const Files = ({ files }: { files: LibraryFile[] }) => <ul className="pub-files">
  {files.map((f) => <li key={f.id}>
    <strong>{f.name}</strong>
    {f.description && <span>{f.description}</span>}
    {/^image\/(png|jpeg|gif|webp|avif)$/.test(f.mime) && <img src={url(f)} alt="" loading="lazy" decoding="async" />}
    {f.mime.startsWith("audio/") && <audio controls preload="none" src={url(f)} />}
    {f.mime.startsWith("video/") && <video controls preload="metadata" src={url(f)} />}
    <small>
      {/^(application\/pdf|text\/(plain|markdown))$/.test(f.mime) && <><a href={url(f)} target="_blank" rel="noopener">Read</a> · </>}
      <a href={`${url(f)}?download`}>Download</a>
    </small>
  </li>)}
</ul>;
