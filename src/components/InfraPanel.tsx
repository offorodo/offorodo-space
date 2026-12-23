"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { fmtWhen } from "@/lib/format";
import { Connections } from "./Connections";
import { Button, Notice, Skeleton } from "./ui";

type Metric = { key: string; label: string; unit: string; value: number | null; limit: number | null; state: string; series: [number, number][]; note?: string };
type Provider = { id: string; name: string; status: string; updated_at: string | null; message?: string; metrics: Metric[]; items: { label: string; status: string; time: string | null }[]; warnings: string[] };
const RANGES = [["24h", "24 hours"], ["7d", "7 days"], ["30d", "30 days"]];
const STATUS: Record<string, string> = { ok: "Reporting", partial: "Partly available", unavailable: "Unavailable", unconfigured: "Not connected" };

function show(value: number, unit: string) {
  const n = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (unit === "bytes") return value >= 1024 ** 3 ? `${n(value / 1024 ** 3)} GB` : `${n(value / 1024 ** 2)} MB`;
  return unit === "count" ? n(value) : `${n(value)} ${unit}`;
}

function Chart({ points, label }: { points: [number, number][]; label: string }) {
  if (points.length < 2) return null;
  const max = Math.max(...points.map((p) => p[1])) || 1, first = points[0][0], span = points[points.length - 1][0] - first || 1;
  const line = points.map(([t, v]) => `${((t - first) / span) * 100},${30 - (v / max) * 28}`).join(" ");
  return <svg className="spark" viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={`${label} history, peak ${max}`}><polyline points={line} /></svg>;
}

/** The Usage tab of the Control Center. */
export function InfraPanel() {
  const [range, setRange] = useState("24h");
  const [data, setData] = useState<Provider[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const [connect, setConnect] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    setBusy(true); setError("");
    apiFetch<{ data: { providers: Provider[] } }>(`/api/v1/infrastructure?range=${range}${tick ? "&refresh=1" : ""}`, { signal: c.signal })
      .then((r) => { setData(r.data.providers); setBusy(false); })
      .catch((e: Error) => { if (!c.signal.aborted) { setError(`Could not load usage. ${e.message}`); setBusy(false); } });
    return () => c.abort();
  }, [range, tick]);

  const warnings = data?.flatMap((p) => p.warnings.map((w) => `${p.name}: ${w}`)) ?? [];
  return <section>
    <p className="muted">Usage and health, read with one key per provider.</p>
    <div className="toolbar">
      <div className="segments" role="group" aria-label="Time range">{RANGES.map(([value, label]) => <button type="button" key={value} aria-pressed={range === value} onClick={() => { setData(null); setRange(value); }}>{label}</button>)}</div>
      <Button disabled={busy} onClick={() => setTick(tick + 1)}>{busy ? "Refreshing…" : "Refresh"}</Button>
      <Button onClick={() => setConnect(true)}>Usage keys</Button>
    </div>
    {connect && <Connections onClose={() => setConnect(false)} onSaved={() => setTick((t) => t + 1)} />}
    {error && <Notice>{error}</Notice>}
    {!data && !error && <Skeleton lines={5} />}
    {data && <>
      <div className="summary">{data.map((p) => <a key={p.id} href={`#${p.id}`}><span>{p.name}</span><strong>{STATUS[p.status]}</strong></a>)}</div>
      {warnings.map((w) => <Notice key={w}>{w}</Notice>)}
      {data.map((p) => <section className="provider" id={p.id} key={p.id}>
        <h2>{p.name}</h2>
        <p className="muted">{STATUS[p.status]}{p.updated_at && ` · updated ${fmtWhen(p.updated_at)}`}</p>
        {p.message && <p>{p.message}</p>}
        <div className="metrics">{p.metrics.map((m) => <div key={m.key} className="metric">
          <span className="muted">{m.label}</span>
          <strong>{m.value === null ? "—" : show(m.value, m.unit)}</strong>
          {m.limit !== null && m.value !== null && <><meter min={0} max={m.limit} high={m.limit * 0.8} value={m.value} /><small>{Math.round((m.value / m.limit) * 100)}% of {show(m.limit, m.unit)}</small></>}
          {m.limit === null && m.value !== null && <small className="muted">No limit reported</small>}
          <Chart points={m.series} label={m.label} />
          <small className="muted">{m.state}{m.note && ` · ${m.note}`}</small>
        </div>)}</div>
        {p.items.map((i, n) => <div className="row" key={n}><span>{i.label}</span><span className="muted">{i.status}{i.time && ` · ${fmtWhen(i.time)}`}</span></div>)}
      </section>)}
    </>}
  </section>;
}
