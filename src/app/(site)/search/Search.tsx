"use client";
import Link from "next/link";
import { useState } from "react";
import { WORK } from "@/lib/work";

const entries = [
  ...WORK.map((w) => ({ name: w.name, text: w.text, href: "/work" })),
  { name: "Writing and notes", text: "Essays and notes.", href: "/writing" },
  { name: "Gallery", text: "Photographs.", href: "/photographs" },
  { name: "About", text: "A personal home for things made and kept: workshop and commonplace book.", href: "/about" },
];

export function Search() {
  const [q, setQ] = useState("");
  const found = entries.filter((e) => `${e.name} ${e.text}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search this site" placeholder="Search this site" />
      <p role="status">{found.length ? `${found.length} found` : "Nothing found. Try a shorter word."}</p>
      {found.map((e) => <article key={e.name}><h2><Link href={e.href}>{e.name}</Link></h2><p>{e.text}</p></article>)}
    </>
  );
}
