"use client";
import { useState } from "react";
import { getApi } from "@/lib/api";
import { Button, Notice } from "./ui";
import { toast } from "./toast";

const tags = (json: string) => JSON.parse(json || "[]") as string[];

async function backup() {
  const api = getApi();
  const [projects, bookmarks, collections, vaults, homepage] = await Promise.all([api.getProjects(), api.getBookmarks(), api.getCollections(), api.getVaults(), api.getHomepageConfig()]);
  const data = {
    exported_at: new Date().toISOString(), homepage, projects, bookmarks,
    collections: await Promise.all(collections.map((c) => api.getCollection(c.id))),
    vaults: await Promise.all(vaults.map(async (v) => ({ ...v, notes: await api.getNotes(v.id) }))),
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `offorodo-backup-${data.exported_at.slice(0, 10)}.json` }).click();
  URL.revokeObjectURL(url);
  return "Backup downloaded";
}

async function signOutOthers() {
  const others = (await getApi().getSessions()).filter((s) => !s.current);
  for (const s of others) await getApi().revokeSession(s.id);
  return `Signed out ${others.length} other session(s)`;
}

async function makePrivate() {
  const api = getApi(), open = <T extends { visibility: string }>(list: T[]) => list.filter((x) => x.visibility !== "private");
  let count = 0;
  for (const p of open(await api.getProjects())) { await api.updateProject(p.id, { title: p.title, description: p.description, url: p.url, repository_url: p.repository_url, preview_url: p.preview_url, category: p.category, sort_order: p.sort_order, tags: tags(p.tags_json), visibility: "private" }); count++; }
  for (const b of open(await api.getBookmarks())) { await api.updateBookmark(b.id, { title: b.title, url: b.url, description: b.description, category: b.category, sort_order: b.sort_order, tags: tags(b.tags_json), visibility: "private" }); count++; }
  for (const c of open(await api.getCollections())) { await api.updateCollection(c.id, { title: c.title, description: c.description, visibility: "private" }); count++; }
  return `${count} item(s) made private`;
}

const TOOLS = [
  { title: "Download backup", help: "Projects, bookmarks, collections, notes and homepage settings as one JSON file.", run: backup, confirm: "" },
  { title: "Sign out other sessions", help: "Keeps only this device signed in.", run: signOutOthers, confirm: "Sign out every other session?" },
  { title: "Make everything private", help: "Hides all projects, bookmarks and collections from visitors. Text on your homepage stays.", run: makePrivate, confirm: "Make every project, bookmark and collection private?" },
];

export function AdminTools({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function start(tool: (typeof TOOLS)[number]) {
    if (tool.confirm && !window.confirm(tool.confirm)) return;
    setBusy(tool.title); setError("");
    try { toast(await tool.run()); onDone(); }
    catch { setError(`${tool.title} did not finish. Some changes may have applied; try again.`); }
    finally { setBusy(""); }
  }
  return <section className="sec">
    <h2>Admin tools</h2>
    {error && <Notice>{error}</Notice>}
    {TOOLS.map((tool) => <div className="row" key={tool.title}>
      <span><strong>{tool.title}</strong><br /><small className="muted">{tool.help}</small></span>
      <Button disabled={Boolean(busy)} onClick={() => void start(tool)}>{busy === tool.title ? "Working…" : "Run"}</Button>
    </div>)}
  </section>;
}
