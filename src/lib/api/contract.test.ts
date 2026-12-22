import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import type { Session } from "./types";
import lost from "./contract/lease-lost.error.json";
import session from "./contract/session.response.json";

afterEach(() => vi.unstubAllGlobals());

describe("contract 1.0.0 fixtures (mocked fetch)", () => {
  it("types the session fixture", () => {
    const data = session.body.data as Session;
    expect(Object.keys(data).sort()).toEqual(["csrf_token", "session", "user"]);
  });

  it("keeps the canonical error code", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(lost.body), { status: 409 }));
    await expect(apiFetch("/x")).rejects.toMatchObject({ code: "lease_lost", status: 409 });
  });
});
