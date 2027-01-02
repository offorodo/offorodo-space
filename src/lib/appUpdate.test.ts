import { describe, expect, it } from "vitest";
import { shouldReload, STILL_OPENING } from "./appUpdate";

const opening = { sinceStart: 500, touched: false, typed: false, hidden: false };

describe("shouldReload", () => {
  it("switches at once while the app is still opening", () => expect(shouldReload(opening)).toBe(true));
  it("waits once the app is in use", () => {
    expect(shouldReload({ ...opening, touched: true })).toBe(false);
    expect(shouldReload({ ...opening, sinceStart: STILL_OPENING })).toBe(false);
  });
  it("switches while out of sight", () => expect(shouldReload({ ...opening, touched: true, sinceStart: 60_000, hidden: true })).toBe(true));
  it("never throws away typing", () => expect(shouldReload({ ...opening, typed: true, hidden: true })).toBe(false));
});
