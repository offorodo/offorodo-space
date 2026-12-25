import { describe, expect, it } from "vitest";
import { listedChange } from "./publish";
import type { HomepageConfig } from "./api/types";

const base: HomepageConfig = { title: "t", description: "d", show_projects: true, show_bookmarks: false, show_collections: false,
  selected_project_ids: ["a"], selected_bookmark_ids: [], selected_collection_ids: [], hidden_blocks: ["links", "files"] };

describe("listing on the homepage", () => {
  it("adds an item and switches its section on", () => {
    expect(listedChange(base, "bookmark", "x", true, [])).toEqual({ selected_bookmark_ids: ["x"], show_bookmarks: true, hidden_blocks: ["files"] });
  });
  it("removes only that item", () => {
    expect(listedChange(base, "project", "a", false, [])).toEqual({ selected_project_ids: [] });
  });
  it("keeps the others on a homepage that showed everything", () => {
    const fresh = { ...base, selected_project_ids: undefined as unknown as string[] };
    expect(listedChange(fresh, "project", "b", true, ["a", "b"]).selected_project_ids).toEqual(["a", "b"]);
  });
});
