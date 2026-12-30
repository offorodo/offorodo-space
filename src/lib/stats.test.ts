import { describe, expect, it } from "vitest";
import { duration, heatmap, storageLevel } from "./stats";

describe("reading statistics", () => {
  it("lays out whole weeks ending today without inventing activity", () => {
    const cells = heatmap([{ day: "2026-12-29", seconds: 600, finished: 0 }], "2026-12-30");
    expect(new Date(`${cells[0]!.day}T00:00:00Z`).getUTCDay()).toBe(0);
    expect(cells.at(-1)).toMatchObject({ day: "2026-12-30", level: 0 });
    expect(cells.filter((c) => c.level)).toEqual([{ day: "2026-12-29", seconds: 600, finished: 0, level: 2 }]);
  });
  it("formats time and warns before storage is full", () => {
    expect([duration(45), duration(600), duration(3900)]).toEqual(["45s", "10 min", "1 h 5 min"]);
    expect([storageLevel(1, 100), storageLevel(80, 100), storageLevel(96, 100), storageLevel(100, 100)]).toEqual(["ok", "near", "critical", "full"]);
  });
});
