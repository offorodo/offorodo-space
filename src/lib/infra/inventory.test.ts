import { describe, expect, it } from "vitest";
import { filterRows, rowsOf, stateOf, type Account, type Listing, type Snapshot } from "./inventory";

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
