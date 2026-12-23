"use client";
import { useEffect, useState } from "react";
import { getApi } from "@/lib/api";
import { Button, Notice, Skeleton } from "../ui";
import { toast } from "../toast";

type Kind = "project" | "bookmark" | "collection";
type Entry = { kind: Kind; id: string; title: string; visibility: "public" | "unlisted" };

async function load(): Promise<Entry[]> {
  const api = getApi();
  const [projects, bookmarks, collections] = await Promise.all([api.getProjects(), api.getBookmarks(), api.getCollections()]);
  return ([["project", projects], ["bookmark", bookmarks], ["collection", collections]] as const).flatMap(([kind, list]) =>
    list.flatMap((x) => x.visibility === "private" ? [] : [{ kind, id: x.id, title: x.title, visibility: x.visibility }]));
}

/** The API keeps every field that is left out of an update. */
function hide({ kind, id }: Entry) {
  const api = getApi(), change = { visibility: "private" as const };
  if (kind === "project") return api.updateProject(id, change);
  if (kind === "bookmark") return api.updateBookmark(id, change);
  return api.updateCollection(id, change);
}

export function Visibility() {
  const [items, setItems] = useState<Entry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { load().then(setItems).catch(() => { setItems([]); setError("Could not load your library."); }); }, []);

  async function makePrivate(chosen: Entry[]) {
    setBusy(true); setError("");
    let done = 0;
    for (const entry of chosen) {
      try {
        await hide(entry);
        setItems((current) => current?.filter((i) => i.id !== entry.id) ?? null);
        done++;
      } catch { setError(`Could not hide “${entry.title}”. It may still be visible.`); }
    }
    if (done) toast(done === 1 ? "Now private" : `${done} items are now private`);
    setBusy(false);
  }

  if (!items) return <Skeleton lines={4} />;
  return <>
    {error && <Notice>{error}</Notice>}
    {!items.length ? !error && <p className="muted">No projects, bookmarks or collections are public or unlisted.</p> : <>
      <div className="bar">
        <p className="muted">{items.length} item{items.length === 1 ? " is" : "s are"} not private. Homepage text is edited in the Homepage tab.</p>
        <Button disabled={busy} onClick={() => { if (window.confirm(`Make all ${items.length} items private?`)) void makePrivate(items); }}>Make all private</Button>
      </div>
      <ul className="list">{items.map((i) => <li className="item" key={i.id}>
        <span className="grow"><strong>{i.title}</strong><small className="muted">{i.kind} · {i.visibility}</small></span>
        <Button disabled={busy} onClick={() => void makePrivate([i])}>Make private</Button>
      </li>)}</ul>
    </>}
  </>;
}
