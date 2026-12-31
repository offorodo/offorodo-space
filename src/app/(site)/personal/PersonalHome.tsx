import Link from "next/link";
import { Reveal } from "../Reveal";
import { extraBlocks } from "../Extras";
import { Knock } from "./Knock";
import { excerpt, fromCollections, fromFiles, fromLinks, fromOwn, fromProjects, fromSections, host, itemHref, type Data, type Item } from "./items";
import { placeOf } from "@/lib/library";
import { blockLabel, blockOrder, DEFAULT_SECTIONS, type BlockId } from "@/lib/sections";
import type { HomepageConfig } from "@/lib/api/types";

const pick = <T extends { id: string }>(all: T[], ids?: string[]) => ids ? ids.flatMap((id) => all.filter((x) => x.id === id)) : all;
const stagger = (i: number) => Math.min(i, 5) * 70;

/** One list, five layouts: each kind of resource is set differently. */
function List({ items, look }: { items: Item[]; look: "articles" | "notes" | "index" | "projects" | "shelf" | "gallery" }) {
  return <div className={`ps-${look}`}>
    {items.map((item, i) => <Reveal key={item.id} delay={stagger(i)}>
      <Link className="ps-item" href={itemHref(item)}>
        {look === "gallery" ? <>
          <img src={`/blob/files/${item.id}`} alt={item.text || item.title} loading="lazy" decoding="async" />
          <span className="ps-caption">{item.text || item.title}</span>
        </> : <>
          <span className="ps-body">
            <h3>{item.title}</h3>
            {item.text && <span className="ps-text">{excerpt(item.text, look === "notes" ? 260 : 170)}</span>}
          </span>
          {look === "articles" && item.image && <img src={item.image} alt="" loading="lazy" decoding="async" />}
          {(item.url || item.file) && <small>{item.file ? item.file.mime.split("/").pop() : host(item.url)}</small>}
        </>}
      </Link>
    </Reveal>)}
  </div>;
}

export default function PersonalHome({ config, data }: { config: HomepageConfig; data: Data }) {
  // The built-in starter passages are not the owner's writing, so they are left out here.
  const writing = config.sections === DEFAULT_SECTIONS ? [] : fromSections(config);
  const links = fromLinks(config.show_bookmarks ? pick(data.links, config.selected_bookmark_ids) : []);
  const projects = fromProjects(config.show_projects ? pick(data.projects, config.selected_project_ids) : []);
  const collections = fromCollections(config.show_collections ? pick(data.collections, config.selected_collection_ids) : []);
  const photos = fromFiles(data.files.filter((f) => placeOf(f) === "photos"));
  const files = fromFiles(data.files.filter((f) => placeOf(f) === "files"));
  const list = (items: Item[], look: Parameters<typeof List>[0]["look"]) => items.length ? <List items={items} look={look} /> : null;

  const content: Record<BlockId, React.ReactNode> = {
    ...extraBlocks(config, data),
    posts: list(writing.filter((w) => !w.note), "articles"),
    notes: list(writing.filter((w) => w.note), "notes"),
    links: list(links, "index"),
    elsewhere: list(fromOwn(config), "index"),
    projects: list(projects, "projects"),
    collections: list(collections, "shelf"),
    photos: list(photos, "gallery"),
    files: list(files, "index"),
  };
  const shown = blockOrder(config.order).filter((id) => !config.hidden_blocks?.includes(id) && content[id]);

  return <div className="ps">
    <div className="ps-intro">
      <p className="ps-kicker">A personal space on the internet</p>
      <h1>{config.title}</h1>
      <p className="ps-lede">{config.description}</p>
      {shown.length > 1 && <nav aria-label="Contents">{shown.map((id) => <a key={id} href={`#${id}`}>{blockLabel(id)}</a>)}</nav>}
    </div>
    {!shown.length && <p className="ps-empty">Nothing has been published yet.</p>}
    {shown.map((id) => <section key={id} id={id} className="ps-section" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{blockLabel(id)}</h2>
      <div>{content[id]}</div>
    </section>)}
    <div className="ps-end"><Knock /></div>
  </div>;
}
