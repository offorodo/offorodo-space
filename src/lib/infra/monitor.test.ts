import { expect, it } from "vitest";
import { group, month, readingOf, rollup, summarize, type Metric, type Provider } from "./monitor";

const at = (s: string) => Date.parse(s);
const provider = { status: "ok" } as Provider;
const metric = (value: number | null, state = "live") => ({ value, state }) as Metric;

it("keeps zero, unsupported, unavailable and delayed apart", () => {
  expect([metric(0, "delayed"), metric(null, "unsupported"), metric(null, "unavailable"), metric(5, "delayed"), undefined]
    .map((m) => readingOf(provider, m))).toEqual(["zero", "unsupported", "unavailable", "delayed", "not_collected"]);
  expect(readingOf({ status: "unconfigured" } as Provider, undefined)).toBe("not_connected");
});

it("adds counters and averages levels", () => {
  expect(summarize("http", [[1, 2], [2, 4]])).toEqual({ value: 6, peak: 4 });
  expect(summarize("memory", [[1, 2], [2, 4]])).toEqual({ value: 3, peak: 4 });
  expect(summarize("http", [])).toBeNull();
});

it("skips the partly covered first day and marks today", () => {
  const days = rollup([[at("2026-12-01T12:00Z"), 1], [at("2026-12-02T01:00Z"), 2], [at("2026-12-03T01:00Z"), 3]], at("2026-12-01T10:00Z"), at("2026-12-03T05:00Z"));
  expect(Object.keys(days)).toEqual(["2026-12-02", "2026-12-03"]);
  expect(days["2026-12-03"].part).toBe(true);
  expect(group("http", days, "week")).toEqual([{ label: "2026-11-30", value: 5, peak: 3, days: 2, part: true }]);
});

it("forecasts only with seven complete days", () => {
  const days = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`2026-12-0${i + 1}`, { sum: 10, n: 1, max: 10 }]));
  expect(month(days, at("2026-12-08T00:00Z"), 100)).toMatchObject({ used: 70, forecast: 300, remaining: 30 });
  delete days["2026-12-07"];
  expect(month(days, at("2026-12-08T00:00Z"), null).forecast).toBeNull();
});
