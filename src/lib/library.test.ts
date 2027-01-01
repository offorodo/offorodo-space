import { describe, expect, it } from "vitest";
import { category, inline, placeOf, warning } from "./library";
it("categorises, blocks active content and warns", () => {
  expect(category("audio/mpeg")).toBe("Audio");
  expect([inline("image/png"), inline("image/svg+xml"), inline("text/html")]).toEqual([true, false, false]);
  expect([warning(69, 100), warning(85, 100), warning(120, 100)]).toEqual([null, 85, 100]);
});

describe("placeOf", () => {
  it("sorts by type unless a section was chosen", () => {
    expect(placeOf({ mime: "image/png" })).toBe("photos");
    expect(placeOf({ mime: "image/png", section: "files" })).toBe("files");
    expect(placeOf({ mime: "application/pdf", section: "photos" })).toBe("files");
  });
});

it("never renders a type that smuggles in a second one", async () => {
  const { inline } = await import("./library");
  expect(inline("audio/mpeg")).toBe(true);
  expect(inline("audio/a, text/html")).toBe(false);
});
