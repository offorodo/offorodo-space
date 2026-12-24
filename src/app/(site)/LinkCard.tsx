import { Suspense } from "react";
import { unstable_cache } from "next/cache";
import { readPage } from "@/lib/linkMeta";
import { CardImage, Favicon } from "./CardImage";

/** A day per address. Failures throw so they are retried instead of being remembered. */
const cached = unstable_cache(async (url: string) => {
  const page = await readPage(url, 4000);
  if (!page) throw new Error("unreadable");
  return page;
}, ["public-link-meta"], { revalidate: 86400 });

type Props = {
  url: string; title: string; description?: string; category?: string;
  /** The owner's own picture, preferred over the site's. */
  image?: string | null;
  source?: string | null;
  /** Projects always carry a picture, falling back to a screenshot. */
  screenshot?: boolean;
};

const web = (value?: string | null) => value && /^https?:\/\//i.test(value) ? value : "";
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

function Card({ url, title, description, category, image, source, screenshot, meta }: Props & { meta?: Awaited<ReturnType<typeof cached>> }) {
  const href = web(url);
  // Browsers block plain http pictures on an https page.
  const picture = [image, meta?.image].find(v => v?.startsWith("https://")) ?? "";
  const text = description || meta?.description;
  return <article className="h-card">
    {(picture || (screenshot && href)) && <div className="h-shot"><CardImage url={href} image={picture} screenshot={screenshot} title={title} /></div>}
    <div className="h-card-body">
      <h3>{href ? <a className="h-cover" href={href} target="_blank" rel="noopener noreferrer">{title}<span className="h-sr"> (opens in a new tab)</span></a> : title}</h3>
      {text && <p>{text}</p>}
      <div className="h-source">
        <Favicon src={meta?.favicon ?? ""} letter={(host(url) || title).charAt(0)} />
        <span>{host(url)}</span>
        {category && category !== "General" && <span className="h-tag">{category}</span>}
        {web(source) && <a href={source!} target="_blank" rel="noopener noreferrer" aria-label={`Source code for ${title}`}>Source</a>}
      </div>
    </div>
  </article>;
}

async function Loaded(props: Props) {
  const meta = web(props.url) ? await cached(props.url).catch(() => undefined) : undefined;
  return <Card {...props} meta={meta} />;
}

/** Shows what the dashboard knows at once, then fills in the site's details as they arrive. */
export function LinkCard(props: Props) {
  return <Suspense fallback={<Card {...props} />}><Loaded {...props} /></Suspense>;
}
