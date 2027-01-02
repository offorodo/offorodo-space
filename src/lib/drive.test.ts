import { describe, expect, it } from "vitest";
import { parts, shownName, trashName, validName } from "./drive";

describe("drive", () => {
  it("splits only files too big for one request", () => {
    expect(parts(0)).toBe(0);
    expect(parts(90e6)).toBe(0);
    expect(parts(200 * 1024 * 1024)).toBe(4);
  });
  it("keeps the real name behind a Trash stamp", () => {
    expect(shownName(trashName("a~b.pdf"))).toBe("a~b.pdf");
    expect(shownName("2027~notes.md")).toBe("2027~notes.md");
  });
  it("refuses names that are paths", () => {
    expect([".", "..", "a/b", "a\\b", ""].some(validName)).toBe(false);
    expect(validName("Report (final).pdf")).toBe(true);
  });
});
