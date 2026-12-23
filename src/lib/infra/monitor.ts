/** Pure calculations for the Monitoring view. Inputs are provider readings; nothing is filled in. */
export type Point = [number, number];
export type Metric = { key: string; label: string; unit: string; value: number | null; limit: number | null; state: string; series: Point[]; note?: string };
export type Provider = { id: string; name: string; status: string; updated_at: string | null; message?: string; metrics: Metric[]; items: { label: string; status: string; time: string | null }[]; warnings: string[] };

/** Totals add up over time. Everything else is a level, shown as average and peak. */
export const COUNTERS = new Set(["requests", "errors", "http", "bandwidth"]);
const DAY = 86_400_000;

export type Reading = "ok" | "zero" | "delayed" | "unavailable" | "unsupported" | "not_collected" | "not_connected";
export const READING_LABEL: Record<Reading, string> = {
  ok: "Current", zero: "Zero usage", delayed: "Delayed", unavailable: "Unavailable",
  unsupported: "Unsupported", not_collected: "Not collected", not_connected: "Not connected",
};
export function readingOf(provider: Provider | undefined, metric: Metric | undefined): Reading {
  if (!provider) return "not_collected";
  if (provider.status === "unconfigured") return "not_connected";
  if (!metric) return provider.status === "unavailable" ? "unavailable" : "not_collected";
  if (metric.value === null) return metric.state === "unsupported" ? "unsupported" : "unavailable";
  if (metric.value === 0) return "zero";
  return metric.state === "delayed" ? "delayed" : "ok";
}

export const within = (points: Point[], from: number, to: number) => points.filter(([t]) => t >= from && t <= to);
export function summarize(key: string, points: Point[]) {
  if (!points.length) return null;
  const sum = points.reduce((t, p) => t + p[1], 0);
  const peak = Math.max(...points.map((p) => p[1]));
  return { value: COUNTERS.has(key) ? sum : sum / points.length, peak };
}

/** Labels name the service, so switching services never mixes their history. */
export const idOf = (provider: string, m: Metric) => `${provider}.${m.key}:${m.label}`;

export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
export type Day = { sum: number; n: number; max: number; part?: boolean };
export type Days = Record<string, Day>;

/** Daily totals for every day the window covers from its start. Today is marked partial. */
export function rollup(points: Point[], windowStart: number, now: number): Days {
  const out: Days = {};
  for (const [t, v] of points) {
    const day = dayOf(t);
    if (Date.parse(day) < windowStart) continue;
    const d = (out[day] ??= { sum: 0, n: 0, max: v });
    d.sum += v; d.n++; d.max = Math.max(d.max, v);
    if (day === dayOf(now)) d.part = true;
  }
  return out;
}

export type Period = "day" | "week" | "month";
export function periodOf(day: string, period: Period) {
  if (period === "day") return day;
  if (period === "month") return day.slice(0, 7);
  const t = Date.parse(day);
  return dayOf(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY); // Monday
}
export function group(key: string, days: Days, period: Period): { label: string; value: number; peak: number; days: number; part: boolean }[] {
  const out = new Map<string, Day & { days: number }>();
  for (const [day, d] of Object.entries(days).sort(([a], [b]) => a.localeCompare(b))) {
    const label = periodOf(day, period);
    const g = out.get(label) ?? { sum: 0, n: 0, max: d.max, days: 0, part: false };
    g.sum += d.sum; g.n += d.n; g.max = Math.max(g.max, d.max); g.days++; g.part ||= d.part;
    out.set(label, g);
  }
  return [...out].map(([label, g]) => ({ label, value: COUNTERS.has(key) ? g.sum : g.sum / g.n, peak: g.max, days: g.days, part: !!g.part }));
}

export const MIN_FORECAST_DAYS = 7;
/** Calendar month (UTC) for a total. A forecast needs a week of complete days. */
export function month(days: Days, now: number, limit: number | null) {
  const today = dayOf(now), prefix = today.slice(0, 7), date = new Date(now);
  const length = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const rows = Object.entries(days).filter(([d]) => d.startsWith(prefix) && d <= today);
  const used = rows.reduce((t, [, d]) => t + d.sum, 0);
  const complete = rows.filter(([d, v]) => d !== today && !v.part);
  const perDay = complete.length >= MIN_FORECAST_DAYS ? complete.reduce((t, [, d]) => t + d.sum, 0) / complete.length : null;
  const forecast = perDay === null ? null : used + perDay * (length - date.getUTCDate());
  return { used, covered: rows.length, elapsed: date.getUTCDate(), forecast, remaining: limit === null ? null : Math.max(0, limit - used) };
}

export function fmt(value: number, unit: string) {
  const n = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: v < 10 ? 3 : 1 });
  if (unit === "bytes") return value >= 1024 ** 3 ? `${n(value / 1024 ** 3)} GiB` : `${n(value / 1024 ** 2)} MiB`;
  return unit === "count" || !unit ? n(value) : `${n(value)} ${unit}`;
}
