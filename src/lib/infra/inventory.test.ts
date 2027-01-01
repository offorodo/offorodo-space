import { describe, expect, it } from "vitest";
import { PAGE_SIZE, filterRows, isOld, paginate, rowsOf, sortRows, stateOf, usage, type Account, type Listing, type Row, type Snapshot } from "./inventory";

const account = (id: string, provider: string, label: string): Account => ({ id, provider, label, source: "control_center", updated_at: null });
const listing: Listing = { ready: true, providers: [{ id: "render", name: "Render", help: "", fields: [] }], accounts: [account("a", "render", "Personal"), account("b", "render", "Work")] };
const snap = (state: Snapshot["state"], name?: string): Snapshot => ({ state, fetched_at: null, message: null, warnings: [],
  resources: name ? [{ id: name, project: "Shop", name, kind: "web service", status: "failed", detail: "build failed", url: null, dashboardUrl: null, updatedAt: null }] : [] });
const none = { q: "", provider: "", account: "", project: "", status: "" };

describe("inventory", () => {
  it("keeps disconnected, loading, unavailable and connected apart", () => {
    expect(stateOf([], {})).toBe("disconnected");
    expect(stateOf(listing.accounts, { a: snap("connected") })).toBe("loading");
    expect(stateOf(listing.accounts, { a: snap("connected"), b: snap("unavailable") })).toBe("unavailable");
    expect(stateOf(listing.accounts, { a: snap("connected"), b: snap("connected") })).toBe("connected");
  });

  it("searches across accounts and combines filters", () => {
    const rows = rowsOf(listing, { a: snap("connected", "api"), b: snap("connected", "worker") });
    expect(filterRows(rows, { ...none, q: "render work fail" }).map((r) => r.name)).toEqual(["worker"]);
    expect(filterRows(rows, { ...none, account: "a", status: "failed" }).map((r) => r.name)).toEqual(["api"]);
    expect(filterRows(rows, { ...none, status: "live" })).toEqual([]);
  });
});

describe("inventory view", () => {
  const row = (name: string, more: Partial<Row> = {}): Row => ({
    id: name, name, project: null, kind: "web service", status: "live", detail: "live", url: null, dashboardUrl: null, updatedAt: null,
    account: { id: "a", provider: "render", label: "Main", source: "control_center", updated_at: null }, providerName: "Render", ...more,
  });

  it("searches repositories and domains and filters by sync state", () => {
    const rows = [row("api", { repo: "https://github.com/o/shop", domains: ["shop.example"] }), row("old", { sync: "missing" })];
    const none = { q: "", provider: "", account: "", project: "", status: "" };
    expect(filterRows(rows, { ...none, q: "shop.example" }).map((r) => r.name)).toEqual(["api"]);
    expect(filterRows(rows, { ...none, sync: "missing" }).map((r) => r.name)).toEqual(["old"]);
  });

  it("sorts within contiguous groups", () => {
    const rows = [row("a", { project: "Y", memory: 1 }), row("b", { project: "X", memory: 5 }), row("c", { project: "Y", memory: 9 })];
    expect(sortRows(rows, "memory", "project").map((r) => r.name)).toEqual(["b", "c", "a"]);
  });

  it("paginates, marks old data and formats usage", () => {
    const items = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => i);
    expect(paginate(items, 9)).toEqual({ pages: 2, page: 2, items: [PAGE_SIZE] });
    expect(isOld("2000-01-01T00:00:00Z")).toBe(true);
    expect(isOld(new Date().toISOString())).toBe(false);
    expect(usage(0.25, 0.5, (v) => `${v}`)).toBe("0.25 of 0.5 (50%)");
    expect(usage(null, 1, String)).toBe("Not available");
  });
});
