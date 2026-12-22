import { afterEach, expect, it, vi } from "vitest";
import { realApi } from "./real";

afterEach(() => vi.unstubAllGlobals());

it("fetches the CSRF token before a mutation when none is held", async () => {
  const json = (data: unknown) => new Response(JSON.stringify({ data }));
  const f = vi.fn().mockResolvedValueOnce(json({ csrf_token: "t1" })).mockResolvedValueOnce(json({ id: "v", name: "A" }));
  vi.stubGlobal("fetch", f);
  await realApi.createVault("A");
  expect(f.mock.calls[0][0]).toBe("/api/v1/auth/session");
  expect(f.mock.calls[1][1].headers["X-CSRF-Token"]).toBe("t1");
});
