import type { HomepageConfig } from "./api/types";

export type ListKind = "project" | "bookmark" | "collection";
export const BLOCK_OF = { project: "projects", bookmark: "links", collection: "collections" } as const;

/** The homepage change that lists (or unlists) one project, link or collection. */
export function listedChange(config: HomepageConfig, kind: ListKind, id: string, on: boolean, publicIds: string[]): Partial<HomepageConfig> {
  const key = `selected_${kind}_ids` as const;
  const show = `show_${kind}s` as const;
  // A homepage that was never saved has no list and shows everything, so keep the others when starting one.
  const before = config[key] ?? (config[show] ? publicIds : []);
  const rest = before.filter((x) => x !== id);
  if (!on) return { [key]: rest };
  return { [key]: [...rest, id], [show]: true, hidden_blocks: (config.hidden_blocks ?? []).filter((x) => x !== BLOCK_OF[kind]) };
}
