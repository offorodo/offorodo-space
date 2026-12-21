import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";

const reply = (status: number, body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
afterEach(() => vi.unstubAllGlobals());

describe("apiFetch", () => {
  it("returns parsed JSON and sends credentials", async () => {
    const f = reply(200, { ok: true });
    vi.stubGlobal("fetch", f);
    expect(await apiFetch("/x")).toEqual({ ok: true });
    expect(f.mock.calls[0][1].credentials).toBe("include");
  });
  it.each([[401, "unauthorized"], [501, "not_implemented"], [503, "server"], [400, "client"]])("maps %i to %s", async (status, kind) => {
    vi.stubGlobal("fetch", reply(status, { error: { code: "X", message: "m" } }));
    await expect(apiFetch("/x")).rejects.toMatchObject({ kind, message: "m" });
  });
  it("maps network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fail")));
    await expect(apiFetch("/x")).rejects.toMatchObject({ kind: "network" });
  });
});
