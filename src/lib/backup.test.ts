import { describe, expect, it, vi } from "vitest";
import type { SpaceApi } from "./api/types";
import { parseBackup, planRestore, runRestore, type Backup, type Library } from "./backup";

const project = (id: string, title: string) => ({ id, title, url: "https://a.example", description: "", repository_url: null, preview_url: null, category: "Other", tags_json: "[]", visibility: "public" as const, sort_order: 0, created_at: "", updated_at: "" });
const empty: Library = { projects: [], bookmarks: [], collections: [], vaults: [] };
const backup: Backup = {
  ...empty, exported_at: "",
  projects: [project("old1", "Kept"), project("old2", "Missing")],
  collections: [{ id: "c", title: "Set", description: "", visibility: "public", sort_order: 0, created_at: "", updated_at: "", items: ["old1", "old2"].map((id) => ({ item_type: "project" as const, item_id: id, item_title: id, sort_order: 0, created_at: "" })) }],
};

describe("restore", () => {
  it("rejects files that are not backups", () => {
    expect(() => parseBackup("nope")).toThrow("valid JSON");
    expect(() => parseBackup('{"projects":[]}')).toThrow("complete");
    expect(parseBackup(JSON.stringify(backup)).projects).toHaveLength(2);
  });

  it("adds only what is missing, privately, and relinks collections", async () => {
    const plan = planRestore(backup, { ...empty, projects: [project("now1", "Kept")] });
    expect(plan.count).toMatchObject({ projects: 1, collections: 1 });
    const api = {
      createProject: vi.fn(async () => project("now2", "Missing")),
      createCollection: vi.fn(async () => ({ id: "newc" })),
      addCollectionItem: vi.fn(async () => {}),
    };
    const result = await runRestore(api as unknown as SpaceApi, plan);
    expect(result).toEqual({ added: 2, failed: [] });
    expect(api.createProject).toHaveBeenCalledWith(expect.objectContaining({ title: "Missing", visibility: "private" }));
    expect(api.addCollectionItem.mock.calls).toEqual([["newc", "project", "now1"], ["newc", "project", "now2"]]);
  });
});
