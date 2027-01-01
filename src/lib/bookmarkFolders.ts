/** Bookmark folders, kept in fields the API already stores: a "folder:Name" tag says which folder a
 *  bookmark is in, and `sort_order` is its place. A folder exists while a bookmark carries its tag. */
export type Foldable = { id: string; tags_json: string; sort_order: number; category: string; updated_at: string };
export type Entry<T> = { key: string; folder: string | null; items: T[] };

const PREFIX = "folder:";
export const FOLDER_NAME_MAX = 40;

export function tagsOf(item: { tags_json: string }): string[] {
  try { const value = JSON.parse(item.tags_json || "[]"); return Array.isArray(value) ? value.filter((t) => typeof t === "string") : []; }
  catch { return []; }
}
export const folderOf = (item: { tags_json: string }) => tagsOf(item).find((t) => t.startsWith(PREFIX))?.slice(PREFIX.length) || null;
export const userTags = (tags: string[]) => tags.filter((t) => !t.startsWith(PREFIX));
/** The folder tag goes first, so the API's limit on the number of tags never drops it. */
export const withFolder = (tags: string[], folder: string | null) => folder ? [PREFIX + folder, ...userTags(tags)] : userTags(tags);

/** `name`, or "name 2", "name 3"… when a folder already has it. */
export function freeName(name: string, taken: string[]) {
  const base = name.trim().slice(0, FOLDER_NAME_MAX) || "New folder";
  let next = base;
  for (let n = 2; taken.includes(next); n++) next = `${base.slice(0, FOLDER_NAME_MAX - 4)} ${n}`;
  return next;
}

/** Never-arranged bookmarks (all at 0) keep the order the page always had. */
export const byPlace = (a: Foldable, b: Foldable) =>
  a.sort_order - b.sort_order || a.category.localeCompare(b.category) || b.updated_at.localeCompare(a.updated_at);

/** Loose bookmarks and folders, in order. A folder sits where its first bookmark is. */
export function group<T extends Foldable>(ordered: T[]): Entry<T>[] {
  const out: Entry<T>[] = [], folders = new Map<string, Entry<T>>();
  for (const item of ordered) {
    const folder = folderOf(item);
    if (folder === null) { out.push({ key: item.id, folder, items: [item] }); continue; }
    const found = folders.get(folder);
    if (found) found.items.push(item);
    else { const made = { key: `folder:${folder}`, folder, items: [item] }; folders.set(folder, made); out.push(made); }
  }
  return out;
}

/** Puts the block of `moving` ids just before or after the block of `target` ids. */
export function move(ids: string[], moving: string[], target: string[], after: boolean): string[] {
  const rest = ids.filter((id) => !moving.includes(id));
  const places = target.map((id) => rest.indexOf(id)).filter((i) => i >= 0);
  if (!places.length) return ids;
  const at = after ? Math.max(...places) + 1 : Math.min(...places);
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)];
}

const GAP = 1024;
/** The fewest new `sort_order` values that make the saved order match `sequence`. */
export function renumber(sequence: { id: string; sort_order: number }[]): Map<string, number> {
  // Keep the longest run of values that already rise; only the others are written.
  const ends: number[] = [], before: number[] = [];
  sequence.forEach((item, i) => {
    if (item.sort_order <= 0) return;
    let at = 0;
    while (at < ends.length && sequence[ends[at]!]!.sort_order < item.sort_order) at++;
    before[i] = at ? ends[at - 1]! : -1;
    ends[at] = i;
  });
  const keep = new Set<number>();
  for (let i = ends.length ? ends[ends.length - 1]! : -1; i >= 0; i = before[i]!) keep.add(i);

  const changes = new Map<string, number>();
  let low = 0;
  for (let i = 0; i < sequence.length;) {
    if (keep.has(i)) { low = sequence[i]!.sort_order; i++; continue; }
    let end = i;
    while (end < sequence.length && !keep.has(end)) end++;
    const count = end - i;
    const high = end < sequence.length ? sequence[end]!.sort_order : low + GAP * (count + 1);
    const step = Math.floor((high - low) / (count + 1));
    // No room left between two neighbours: space everything out again.
    if (step < 1) return new Map(sequence.flatMap((item, n) => item.sort_order === GAP * (n + 1) ? [] : [[item.id, GAP * (n + 1)] as const]));
    for (let n = 0; n < count; n++) changes.set(sequence[i + n]!.id, low + step * (n + 1));
    i = end;
  }
  return changes;
}
