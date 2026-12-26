import { describe, expect, it } from "vitest";
import { locate } from "./reader";

describe("locate", () => {
  it("picks the copy nearest to where the quote was", () => {
    expect(locate("to keep, and to keep again", "keep", 17)).toBe(16);
    expect(locate("to keep, and to keep again", "keep", 0)).toBe(3);
  });
  it("follows a quote that moved and reports one that is gone", () => {
    expect(locate("new words first. keep this", "keep this", 0)).toBe(17);
    expect(locate("rewritten", "keep this", 0)).toBe(-1);
  });
});
