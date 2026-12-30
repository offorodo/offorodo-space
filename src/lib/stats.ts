export type Stats = {
  totals: { saved: number; unread: number; reading: number; finished: number; seconds: number; measured_since: string | null };
  days: { day: string; seconds: number; finished: number }[];
  months: { month: string; seconds: number; finished: number }[];
  completed: { bookmark_id: string; finished_at: string; title: string }[];
};
export type Usage = { used: number; limit: number; configured: boolean; database_used: number | null; database_limit: number };

export const duration = (seconds: number) => seconds < 60 ? `${seconds}s` : seconds < 3600 ? `${Math.round(seconds / 60)} min`
  : `${Math.floor(Math.round(seconds / 60) / 60)} h ${Math.round(seconds / 60) % 60} min`;
export const bytes = (n: number) => n < 1e6 ? `${Math.round(n / 1e3)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`;
export const storageLevel = (used: number, limit: number) => used >= limit ? "full" : used >= limit * 0.95 ? "critical" : used >= limit * 0.8 ? "near" : "ok";

/** 53 weeks ending today, Sunday first, so a 7-row grid lines up by weekday. `today` is YYYY-MM-DD. */
export function heatmap(days: Stats["days"], today: string) {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const end = Date.parse(`${today}T00:00:00Z`);
  const start = end - (52 * 7 + new Date(end).getUTCDay()) * 86_400_000;
  return Array.from({ length: (end - start) / 86_400_000 + 1 }, (_, i) => {
    const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    const { seconds = 0, finished = 0 } = byDay.get(day) ?? {};
    // Under 5, 15 and 30 minutes, then more. A finish without measured time still shows.
    const level = seconds >= 1800 ? 4 : seconds >= 900 ? 3 : seconds >= 300 ? 2 : seconds > 0 || finished > 0 ? 1 : 0;
    return { day, seconds, finished, level };
  });
}
