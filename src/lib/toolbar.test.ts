import { describe, expect, it } from "vitest";
import { placeToolbar } from "./toolbar";

const view = { width: 375, height: 700 }, bar = { width: 250, height: 44 };

describe("placeToolbar", () => {
  it("sits above the selection, centred on it", () =>
    expect(placeToolbar({ left: 100, width: 100, top: 300, bottom: 320 }, bar, view)).toEqual({ left: 25, top: 246 }));
  it("goes below when there is no room above", () =>
    expect(placeToolbar({ left: 100, width: 100, top: 20, bottom: 90 }, bar, view)!.top).toBe(100));
  it("stays inside both side edges", () => {
    expect(placeToolbar({ left: 0, width: 20, top: 300, bottom: 320 }, bar, view)!.left).toBe(8);
    expect(placeToolbar({ left: 360, width: 15, top: 300, bottom: 320 }, bar, view)!.left).toBe(117);
  });
  it("stays on screen for a selection taller than the screen", () =>
    expect(placeToolbar({ left: 20, width: 300, top: -100, bottom: 900 }, bar, view)!.top).toBe(648));
  it("prefers below on touch screens, clear of the system menu", () =>
    expect(placeToolbar({ left: 20, width: 300, top: 300, bottom: 360 }, bar, view, true)!.top).toBe(370));
  it("hides when the selection is scrolled away", () =>
    expect(placeToolbar({ left: 20, width: 300, top: -200, bottom: -50 }, bar, view)).toBeNull());
});
