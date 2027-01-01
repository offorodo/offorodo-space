import { describe, expect, it } from "vitest";
import { byPlace, folderOf, freeName, group, move, renumber, withFolder } from "./bookmarkFolders";

const item = (id: string, sort_order = 0, tags: string[] = []) => ({ id, sort_order, tags_json: JSON.stringify(tags), category: "General", updated_at: id });
const applied = (list: { id: string; sort_order: number }[]) => {
  const changes = renumber(list);
  return list.map((x) => changes.get(x.id) ?? x.sort_order);
};
const rising = (values: number[]) => values.every((v, i) => v > 0 && (!i || v > values[i - 1]!));

describe("bookmark folders", () => {
  it("keeps the person's tags when a folder is set, changed or removed", () => {
    expect(withFolder(["a", "folder:Old"], "New")).toEqual(["folder:New", "a"]);
    expect(withFolder(["folder:Old", "a"], null)).toEqual(["a"]);
    expect(folderOf(item("x", 0, ["a", "folder:Work"]))).toBe("Work");
    expect(folderOf({ tags_json: "broken" })).toBeNull();
  });
  it("shows a folder once, where its first bookmark is", () => {
    const list = [item("a", 1), item("b", 2, ["folder:F"]), item("c", 3), item("d", 4, ["folder:F"])].sort(byPlace);
    expect(group(list).map((e) => [e.key, e.items.length])).toEqual([["a", 1], ["folder:F", 2], ["c", 1]]);
  });
  it("moves a block before or after another", () => {
    expect(move(["a", "b", "c", "d"], ["a"], ["c"], true)).toEqual(["b", "c", "a", "d"]);
    expect(move(["a", "b", "c", "d"], ["d"], ["b", "c"], false)).toEqual(["a", "d", "b", "c"]);
  });
  it("numbers a never-arranged list, then writes one value for one move", () => {
    expect(rising(applied([item("a"), item("b"), item("c")]))).toBe(true);
    const moved = [item("c", 3072), item("a", 1024), item("b", 2048)];
    expect(renumber(moved).size).toBe(1);
    expect(rising(applied(moved))).toBe(true);
  });
  it("respaces when two neighbours have no room between them", () => {
    expect(rising(applied([item("a", 1), item("c", 9), item("b", 2)]))).toBe(true);
    expect(rising(applied([item("a", 1), item("c"), item("b", 2)]))).toBe(true);
  });
  it("gives a second folder of the same name a number", () => {
    expect(freeName("Work", ["Work", "Work 2"])).toBe("Work 3");
    expect(freeName("  ", [])).toBe("New folder");
  });
});
