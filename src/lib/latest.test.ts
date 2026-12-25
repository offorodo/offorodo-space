import { describe, expect, it } from "vitest";
import { latest } from "./latest";

describe("lately", () => {
  it("mixes kinds, newest first, up to the limit", () => {
    const out = latest({
      projects: [{ id: "p", title: "P", url: "", updated_at: "2026-01-01" }] as never,
      links: [{ id: "l", title: "L", url: "https://x.y", updated_at: "2026-03-01" }] as never,
      files: [{ id: "f", name: "a.mp3", mime: "audio/mpeg", created_at: "2026-02-01" }] as never,
    }, 2);
    expect(out.map((x) => [x.kind, x.id])).toEqual([["Link", "l"], ["Audio", "f"]]);
  });
});
