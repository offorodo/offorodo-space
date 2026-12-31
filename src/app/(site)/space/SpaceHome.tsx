import Link from "next/link";
import type { HomepageConfig } from "@/lib/api/types";
import "./space.css";

const FEATURES = [
  ["Overview", "Your starting point for everything in the space."],
  ["Notes", "Write down ideas and keep them."],
  ["Projects", "Keep what you are building in view."],
  ["Bookmarks", "Save links worth returning to."],
  ["Collections", "Group related things together."],
  ["Reading", "Settle in with saved articles."],
  ["Library", "Keep your files close."],
];

export default function SpaceHome({ config }: { config: HomepageConfig }) {
  return <div className="sp">
    <section className="sp-hero">
      <h1>{config.title}</h1>
      <p>{config.description}</p>
      <p className="sp-actions"><Link href="/writing">Read the writing</Link><Link href="/work">See the projects</Link></p>
    </section>
    <section aria-labelledby="sp-inside">
      <h2 id="sp-inside">Inside the dashboard</h2>
      <ul>{FEATURES.map(([name, text]) => <li key={name}><h3>{name}</h3><p>{text}</p></li>)}</ul>
    </section>
  </div>;
}
