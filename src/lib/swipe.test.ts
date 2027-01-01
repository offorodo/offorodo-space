import { describe, expect, it } from "vitest";
import { decide, settle } from "./swipe";

describe("panel swipe", () => {
  it("takes a sideways swipe and leaves scrolling and long presses alone", () => {
    expect(decide(4, 3, 20, true)).toBeNull();
    expect(decide(30, 5, 80, true)).toBe(true);
    expect(decide(-30, 5, 80, false)).toBe(true);
    expect(decide(12, 30, 80, true)).toBe(false);
    expect(decide(-30, 0, 80, true)).toBe(false);
    expect(decide(30, 0, 600, true)).toBe(false);
  });
  it("opens or closes on distance or a flick, and springs back otherwise", () => {
    expect(settle(true, 150, 0, 320)).toBe(true);
    expect(settle(true, 40, 0.8, 320)).toBe(true);
    expect(settle(true, 40, 0, 320)).toBe(false);
    expect(settle(true, 200, -0.8, 320)).toBe(false);
    expect(settle(false, -150, 0, 320)).toBe(false);
    expect(settle(false, -30, 0, 320)).toBe(true);
  });
});
