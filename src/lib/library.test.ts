import { expect, it } from "vitest";
import { category, inline, warning } from "./library";
it("categorises, blocks active content and warns", () => {
  expect(category("audio/mpeg")).toBe("Audio");
  expect([inline("image/png"), inline("image/svg+xml"), inline("text/html")]).toEqual([true, false, false]);
  expect([warning(69, 100), warning(85, 100), warning(120, 100)]).toEqual([null, 85, 100]);
});
