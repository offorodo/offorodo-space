import { describe, expect, it } from "vitest";
import { canOpen } from "./access";

describe("guest pages", () => {
  it("opens only allowed sections", () => {
    const only = ["reading", "notes"];
    for (const path of ["/notes", "/reading", "/read/abc"]) expect(canOpen(path, only), path).toBe(true);
    for (const path of ["/projects", "/dashboard", "/settings", "/trash", "/infrastructure", "/admin", "/themes", "/reading/stats"]) expect(canOpen(path, only), path).toBe(false);
  });
  it("never opens owner pages, whatever the list says", () => {
    expect(canOpen("/settings", ["settings"])).toBe(false);
  });
  it("opens everything for the owner", () => {
    expect(canOpen("/settings", null)).toBe(true);
  });
});
