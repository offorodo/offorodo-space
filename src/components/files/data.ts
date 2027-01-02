import { shownName, type Entry } from "@/lib/drive";
import type { LibraryFile } from "@/lib/library";

export type Rec = LibraryFile & { created_at?: string };
/** One row: either something in the Koofr Drive (`path`) or a Library record (`rec`). */
export type Item = { key: string; name: string; dir: boolean; size: number; mime: string; modified: string | null; path?: string; rec?: Rec };
export type Listing = { entries: Entry[]; dav: { url: string; user: string } };
export type Sort = "name" | "modified" | "size" | "type";

export const fromEntry = (folder: string) => (e: Entry): Item => ({ ...e, key: `${folder}/${e.name}`, path: `${folder}/${e.name}`, name: shownName(e.name) });
export const fromRec = (r: Rec): Item => ({ key: r.id, name: r.name, dir: false, size: r.size, mime: r.mime, modified: r.created_at ?? null, rec: r });

export async function listing(path: string): Promise<Listing> {
  const res = await fetch(`/api/v1/drive?${new URLSearchParams({ path })}`, { cache: "no-store" });
  if (!res.ok) throw new Error(res.status === 503 ? "Koofr is not set up on the API." : res.status === 404 ? "That folder is gone." : "Could not open the folder. Check your connection.");
  return (await res.json()).data;
}
export const why = (e: unknown) => e instanceof Error ? e.message : "Something went wrong.";
export const sizeOf = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;
export const typeOf = (i: Item) => i.dir ? "Folder" : /\.([a-z0-9]{1,8})$/i.exec(i.name)?.[1].toUpperCase() ?? "File";
export const dateOf = (iso: string | null) => iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";
export function arrange(items: Item[], sort: Sort, up: boolean) {
  const by = (a: Item, b: Item) => sort === "size" ? a.size - b.size : sort === "modified" ? (a.modified ?? "").localeCompare(b.modified ?? "")
    : sort === "type" ? typeOf(a).localeCompare(typeOf(b)) : 0;
  return [...items].sort((a, b) => Number(b.dir) - Number(a.dir) || (by(a, b) || a.name.localeCompare(b.name, undefined, { numeric: true })) * (up ? 1 : -1));
}
