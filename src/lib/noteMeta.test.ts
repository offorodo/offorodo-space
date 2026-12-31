import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyServerMeta, markMeta, moveMeta, readTints, saveTint } from "./noteMeta";
import { readLocks } from "./noteLock";

const lock = { lock_salt: "s", lock_hash: "h" };
beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
});

describe("note colour and lock sync", () => {
  it("adopts what another device saved, including removals", () => {
    applyServerMeta("a", { color: "sage", ...lock });
    expect(readTints().a).toBe("sage");
    expect(readLocks().a).toEqual({ salt: "s", hash: "h" });
    applyServerMeta("a", { color: "", lock_salt: "", lock_hash: "" });
    expect(readTints().a).toBe("");
    expect(readLocks().a).toBeUndefined();
  });
  it("keeps a local change that has not been sent, even after the id changes", () => {
    saveTint("local", "rose"); markMeta("local", "color");
    moveMeta("local", "fil_1");
    applyServerMeta("fil_1", { color: "sage" });
    expect(readTints().fil_1).toBe("rose");
  });
  it("keeps older device-only values, and ignores an older API", () => {
    saveTint("a", "clay");
    applyServerMeta("a", { color: null, lock_hash: null });
    applyServerMeta("a", {});
    expect(readTints().a).toBe("clay");
  });
});
