import { describe, expect, it } from "vitest";
import { exportAs, findQuote, urlKey, type Item } from "./reading";

describe("reading", () => {
  it("re-anchors by context after the text moves", () => {
    const text = "New intro. A calm day. A calm night.";
    expect(findQuote(text, { quote: "calm", prefix: "day. A ", suffix: " night", start_offset: 0 })).toBe(25);
    expect(findQuote(text, { quote: "gone", prefix: "", suffix: "", start_offset: 0 })).toBe(-1);
  });
  it("finds a passage whose line breaks differ", () => {
    const text = "First part.Second part.";
    expect(findQuote(text, { quote: "part.\n\nSecond", prefix: "First ", suffix: " part", start_offset: 0 })).toBe(6);
  });
  it("matches duplicate links", () => expect(urlKey("https://www.a.com/x/?utm_source=1#top")).toBe(urlKey("http://a.com/x")));
  it("guards CSV against formulas", () => {
    const item = { id: "1", title: "=1+1", url: "https://a.com", tags_json: "[]", description: "", created_at: "2026-01-01" } as Item;
    expect(exportAs("csv", [item], [])).toContain(`"'=1+1"`);
  });
});
