import { ApiError, type Bookmark, type CollectionDetail, type HomepageConfig, type LibraryItemType, type Project, type SpaceApi } from "./api/types";

export type VaultBackup = { id: string; name: string; notes: { id: string; name: string; content: string }[] };
export type Library = { projects: Project[]; bookmarks: Bookmark[]; collections: CollectionDetail[]; vaults: VaultBackup[] };
export type Backup = Library & { exported_at: string; homepage?: HomepageConfig };

/** The API returns at most this many rows per list and has no next page. */
export const LIMITS = { projects: 200, bookmarks: 300, collections: 200, notes: 500 };

export async function readLibrary(api: SpaceApi): Promise<Library> {
  const [projects, bookmarks, collections, vaults] = await Promise.all([api.getProjects(), api.getBookmarks(), api.getCollections(), api.getVaults()]);
  return {
    projects, bookmarks,
    collections: await Promise.all(collections.map((c) => api.getCollection(c.id))),
    vaults: await Promise.all(vaults.map(async (v) => ({ ...v, notes: await api.getNotes(v.id) }))),
  };
}

/** Lists that hit the API's cap, so a backup of them may be incomplete. */
export function truncated(library: Library): string[] {
  const out = (["projects", "bookmarks", "collections"] as const).filter((k) => library[k].length >= LIMITS[k]) as string[];
  for (const v of library.vaults) if (v.notes.length >= LIMITS.notes) out.push(`notes in “${v.name}”`);
  return out;
}

const isText = (v: unknown): v is string => typeof v === "string";
const rows = (value: unknown, ...keys: string[]) => {
  if (!Array.isArray(value) || !value.every((row) => row && typeof row === "object" && keys.every((k) => isText((row as Record<string, unknown>)[k])))) {
    throw new Error("This file is not a complete Offorodo backup.");
  }
  return value;
};

export function parseBackup(text: string): Backup {
  let data: Record<string, unknown>;
  try { data = JSON.parse(text) as Record<string, unknown>; }
  catch { throw new Error("This file is not valid JSON."); }
  if (!data || typeof data !== "object") throw new Error("This file is not a complete Offorodo backup.");
  rows(data.projects, "id", "title", "url");
  rows(data.bookmarks, "id", "title", "url");
  rows(data.collections, "title").forEach((c) => rows((c as CollectionDetail).items, "item_type", "item_id"));
  rows(data.vaults, "name").forEach((v) => rows((v as VaultBackup).notes, "id", "name", "content"));
  return data as unknown as Backup;
}

/** Splits `wanted` into items already present (matched one to one) and items to add. */
function match<T extends { id: string }>(wanted: T[], have: T[], key: (item: T) => string) {
  const pool = new Map<string, string[]>();
  for (const item of have) pool.set(key(item), [...(pool.get(key(item)) ?? []), item.id]);
  const add: T[] = [], found: [string, string][] = [];
  for (const item of wanted) {
    const id = pool.get(key(item))?.shift();
    if (id) found.push([item.id, id]); else add.push(item);
  }
  return { add, found };
}

const link = (x: { title: string; url: string }) => `${x.url}\n${x.title}`;

export function planRestore(backup: Backup, current: Library) {
  const projects = match(backup.projects, current.projects, link);
  const bookmarks = match(backup.bookmarks, current.bookmarks, link);
  const vaults = backup.vaults.map((v) => {
    const existing = current.vaults.find((c) => c.name === v.name);
    return { name: v.name, existingId: existing?.id, ...match(v.notes, existing?.notes ?? [], (n) => n.name) };
  });
  const collections = backup.collections.map((c) => ({ source: c, existing: current.collections.find((x) => x.title === c.title) }));
  const count = {
    projects: projects.add.length,
    bookmarks: bookmarks.add.length,
    notes: vaults.reduce((n, v) => n + v.add.length, 0),
    vaults: vaults.filter((v) => !v.existingId).length,
    collections: collections.filter((c) => !c.existing).length,
  };
  return { projects, bookmarks, vaults, collections, count };
}
export type RestorePlan = ReturnType<typeof planRestore>;

const tags = (json?: string) => { try { return JSON.parse(json || "[]") as string[]; } catch { return []; } };

/** Adds what is missing. Everything is created private and nothing existing is changed or removed. */
export async function runRestore(api: SpaceApi, plan: RestorePlan, progress: (done: number) => void = () => {}) {
  const ids = new Map<string, string>();
  const failed: string[] = [];
  let added = 0, done = 0;
  async function attempt(label: string, work: () => Promise<void>) {
    try { await work(); added++; }
    catch (e) {
      // A signed-out session would fail every remaining item.
      if (e instanceof ApiError && e.kind === "unauthorized") throw e;
      failed.push(`${label}: ${e instanceof Error ? e.message : "failed"}`);
    }
    progress(++done);
  }

  for (const [kind, part] of [["project", plan.projects], ["bookmark", plan.bookmarks]] as const) {
    for (const [from, to] of part.found) ids.set(`${kind}:${from}`, to);
  }
  for (const p of plan.projects.add) await attempt(p.title, async () => {
    const made = await api.createProject({ title: p.title, description: p.description ?? "", url: p.url, repository_url: p.repository_url, preview_url: p.preview_url, category: p.category, tags: tags(p.tags_json), visibility: "private" });
    ids.set(`project:${p.id}`, made.id);
    if (p.sort_order) await api.updateProject(made.id, { sort_order: p.sort_order });
  });
  for (const b of plan.bookmarks.add) await attempt(b.title, async () => {
    const made = await api.createBookmark({ title: b.title, url: b.url, description: b.description ?? "", category: b.category, tags: tags(b.tags_json), visibility: "private" });
    ids.set(`bookmark:${b.id}`, made.id);
    if (b.sort_order) await api.updateBookmark(made.id, { sort_order: b.sort_order });
  });
  for (const v of plan.vaults) {
    for (const [from, to] of v.found) ids.set(`note:${from}`, to);
    let vaultId = v.existingId;
    if (!vaultId) await attempt(`Vault ${v.name}`, async () => { vaultId = (await api.createVault(v.name)).id; });
    for (const n of v.add) await attempt(n.name, async () => {
      if (!vaultId) throw new Error("its vault could not be created");
      ids.set(`note:${n.id}`, (await api.createNote(vaultId, n.name, n.content)).id);
    });
  }
  for (const { source, existing } of plan.collections) {
    let id = existing?.id;
    if (!id) await attempt(source.title, async () => { id = (await api.createCollection({ title: source.title, description: source.description })).id; });
    if (!id) continue;
    const have = new Set(existing?.items.map((i) => `${i.item_type}:${i.item_id}`));
    for (const item of source.items) {
      const target = ids.get(`${item.item_type}:${item.item_id}`);
      if (!target || have.has(`${item.item_type}:${target}`)) continue;
      try { await api.addCollectionItem(id, item.item_type as LibraryItemType, target); }
      catch { failed.push(`${source.title}: could not add “${item.item_title}”`); }
    }
  }
  return { added, failed };
}
