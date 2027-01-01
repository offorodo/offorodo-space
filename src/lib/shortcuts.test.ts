import { describe, expect, it } from "vitest";
import { hintFor, press, timeout } from "./shortcuts";

describe("shortcuts", () => {
  it("follows sequences", () => {
    expect(press(null, "c", "/notes").pending).toBe("c");
    expect(press("c", "n", "/x").action).toEqual({ go: "/notes" });
    expect(press("p", "a", "/x").action).toEqual({ go: "/admin" });
    expect(press("s", "s", "/x").action).toEqual({ go: "/settings" });
    expect(press("space", "b", "/notes").action).toEqual({ create: "bookmark" });
  });
  it("goes straight to a page with one key", () => {
    expect(press(null, "b", "/notes").action).toEqual({ go: "/bookmarks" });
    expect(timeout("p", "/notes")).toEqual({ go: "/projects" });
  });
  it("makes Space alone depend on the page", () => {
    expect(timeout("space", "/bookmarks")).toEqual({ create: "bookmark" });
    expect(press("space", "space", "/projects").action).toEqual({ create: "project" });
    expect(timeout("space", "/settings")).toBeUndefined();
    expect(timeout("space", "/read/abc")).toBeUndefined();
  });
  it("handles keys that do not fit", () => {
    expect(press("c", "d", "/x").action).toEqual({ go: "/dashboard" });
    expect(press("space", "x", "/x")).toEqual({ handled: false, pending: null });
    expect(press(null, "z", "/x").handled).toBe(false);
  });
  it("labels links", () => {
    expect(hintFor("/infrastructure")).toBe("S C");
    expect(hintFor("/dashboard")).toBe("D");
    expect(hintFor("/trash")).toBe("");
  });
});
