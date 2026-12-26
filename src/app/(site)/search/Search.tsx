"use client";
import Link from "next/link";
import { useState } from "react";
export type Entry = { id: string; name: string; text: string; href: string };

const pages: Entry[] = [
  { id: "page-writing", name: "Writing and notes", text: "Essays and notes.", href: "/writing" },
  { id: "page-gallery", name: "Gallery", text: "Photographs.", href: "/photographs" },
  { id: "page-about", name: "About", text: "A personal home for things made and kept: workshop and commonplace book.", href: "/about" },
];

export function Search({ entries }: { entries: Entry[] }) {
  const [q, setQ] = useState("");
  const found = [...entries, ...pages].filter((e) => `${e.name} ${e.text}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search this site" placeholder="Search this site" />
      <p role="status">{found.length ? `${found.length} found` : "Nothing found. Try a shorter word."}</p>
      {found.map((e) => <article key={e.id}><h2><Link href={e.href}>{e.name}</Link></h2><p>{e.text.slice(0, 160)}</p></article>)}
    </>
  );
}
