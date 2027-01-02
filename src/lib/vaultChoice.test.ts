import { afterEach, describe, expect, it, vi } from "vitest";
import { pickVault, readVault, saveVault } from "./vaultChoice";

const vaults = [{ id: "new" }, { id: "used" }];
afterEach(() => vi.unstubAllGlobals());

describe("vault choice", () => {
  it("restores the saved vault, or the first one if it is gone", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    saveVault("used");
    expect(pickVault(vaults, undefined, readVault())).toBe("used");
    expect(pickVault(vaults, "deleted")).toBe("new");
    expect(pickVault([], "used")).toBe("");
  });
  it("copes with blocked storage", () => {
    vi.stubGlobal("localStorage", undefined);
    saveVault("used");
    expect(readVault()).toBe("");
  });
});
