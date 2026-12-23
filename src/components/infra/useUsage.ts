"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { SYNC_EVERY } from "@/lib/infra/inventory";
import { idOf, rollup, type Days, type Provider } from "@/lib/infra/monitor";

export type Range = "24h" | "7d" | "30d";
const HOURS: Record<Range, number> = { "24h": 24, "7d": 168, "30d": 720 };
const STORE = "os.usage.daily", LIMITS = "os.usage.limits";

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage off or full: keep it in memory */ }
}

/**
 * One request per range, reused for five minutes. Daily totals from each answer are kept in this
 * browser, so history grows past the 30 days the API returns.
 */
export function useUsage(range: Range) {
  const cache = useRef(new Map<Range, { at: number; data: Provider[] }>());
  const current = useRef(range);
  const [data, setData] = useState<Provider[] | null>(null);
  const [history, setHistory] = useState<Record<string, Days>>({});
  const [limits, setLimits] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (force = false) => {
    const wanted = current.current;
    const hit = cache.current.get(wanted);
    if (hit) setData(hit.data);
    if (hit && !force && Date.now() - hit.at < SYNC_EVERY - 1000) return;
    setBusy(true);
    try {
      const { data: body } = await apiFetch<{ data: { providers: Provider[] } }>(`/api/v1/infrastructure?range=${wanted}${force ? "&refresh=1" : ""}`, { timeoutMs: 45_000 });
      cache.current.set(wanted, { at: Date.now(), data: body.providers });
      const saved = read<Record<string, Days>>(STORE, {});
      for (const p of body.providers) {
        if (!p.updated_at) continue;
        const read_at = Date.parse(p.updated_at);
        for (const m of p.metrics) {
          const id = idOf(p.id, m);
          if (m.series.length) saved[id] = { ...saved[id], ...rollup(m.series, read_at - HOURS[wanted] * 3_600_000, read_at) };
        }
      }
      write(STORE, saved); setHistory(saved);
      if (current.current === wanted) { setData(body.providers); setError(""); }
    } catch (e) { if (current.current === wanted) setError(`Could not load usage. ${(e as Error).message}`); }
    finally { if (current.current === wanted) setBusy(false); }
  }, []);

  useEffect(() => { setHistory(read(STORE, {})); setLimits(read(LIMITS, {})); }, []);
  useEffect(() => {
    current.current = range;
    setData(cache.current.get(range)?.data ?? null); setBusy(false); setError("");
    void load();
    const tick = () => { if (!document.hidden) void load(); };
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [range, load]);

  return {
    data, history, limits, error, busy,
    refresh: () => load(true),
    reload: () => { cache.current.clear(); return load(true); },
    setLimit(id: string, value: number | null) {
      const next = { ...limits };
      if (value === null) delete next[id]; else next[id] = value;
      write(LIMITS, next); setLimits(next);
    },
    clearHistory() { write(STORE, {}); setHistory({}); },
  };
}
