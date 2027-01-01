"use client";
import { useState } from "react";
import { fmtWhen } from "@/lib/format";
import { accountName, fmtBytes, fmtCpu, rowKey, rowsOf, type Row } from "@/lib/infra/inventory";
import { COUNTERS, MIN_FORECAST_DAYS, READING_LABEL, dayOf, fmt, group, idOf, month, readingOf, rollup, summarize, within, type Days, type Metric, type Period, type Provider } from "@/lib/infra/monitor";
import { Connections } from "../Connections";
import { Button, Notice, Skeleton } from "../ui";
import { Chart } from "./Chart";
import { FreeLimits } from "./FreeLimits";
import { useInventory } from "./useInventory";
import { useUsage, type Range } from "./useUsage";

const PROVIDERS = [["render", "Render"], ["cloudflare", "Cloudflare"], ["vercel", "Vercel"], ["railway", "Railway"]] as const;
type Source = Partial<Record<(typeof PROVIDERS)[number][0], string>>;
/** Which API metric answers each requirement. An empty entry means nothing reads it yet. */
const COVERAGE: [string, Source][] = [
  ["CPU", { render: "cpu", cloudflare: "cpu_p50" }],
  ["RAM", { render: "memory" }],
  ["Outbound bandwidth", { render: "bandwidth", vercel: "bandwidth" }],
  ["Incoming traffic", {}],
  ["HTTP requests", { render: "http", cloudflare: "requests" }],
  ["Worker and function invocations", { cloudflare: "requests", vercel: "invocations" }],
  ["Persistent storage", { render: "disk" }],
  ["Database storage", {}],
  ["Deployments", { vercel: "deployments" }],
  ["Build minutes", {}],
  ["Execution duration", { vercel: "execution" }],
  ["Daily request quota", { cloudflare: "requests_today" }],
];
const HEADLINE = COVERAGE.slice(0, 3);
const DAY = 86_400_000;

export function Monitor() {
  const [preset, setPreset] = useState<Range | "custom">("30d");
  const [from, setFrom] = useState(() => dayOf(Date.now() - 6 * DAY));
  const [to, setTo] = useState(() => dayOf(Date.now()));
  const [period, setPeriod] = useState<Period>("day");
  const [picked, setPicked] = useState("");
  const [connect, setConnect] = useState(false);
  const usage = useUsage(preset === "custom" ? "30d" : preset);
  const inventory = useInventory();
  const { data, history, limits } = usage;

  const custom = preset === "custom";
  const start = custom ? Date.parse(from) || 0 : 0;
  const end = custom ? (Date.parse(to) || Date.now()) + DAY - 1 : Number.MAX_SAFE_INTEGER;
  const find = (id: string) => data?.find((p) => p.id === id);
  const series = data?.flatMap((p) => p.metrics.filter((m) => m.series.length || history[idOf(p.id, m)]).map((m) => ({ id: idOf(p.id, m), provider: p, metric: m }))) ?? [];
  const chosen = series.find((s) => s.id === picked) ?? series.find((s) => s.metric.key === "bandwidth") ?? series[0];

  const rows = inventory.listing ? rowsOf(inventory.listing, inventory.snapshots) : [];
  const now = Date.now();
  const quotas = series.filter((s) => COUNTERS.has(s.metric.key) && s.metric.key !== "errors")
    .map((s) => ({ ...s, limit: limits[s.id] ?? null, m: month(history[s.id] ?? {}, now, limits[s.id] ?? null) }));
  const warnings = [
    ...(data?.flatMap((p) => p.warnings.map((w) => `${p.name}: ${w}`)) ?? []),
    ...quotas.flatMap(({ provider, metric, limit, m }) => !limit ? [] : m.used >= limit * 0.8
      ? [`${provider.name}: ${metric.label} has used ${Math.round((m.used / limit) * 100)}% of your monthly limit.`]
      : m.forecast !== null && m.forecast > limit ? [`${provider.name}: ${metric.label} is forecast to pass your monthly limit.`] : []),
    ...rows.flatMap((r) => ([["CPU", r.cpu, r.cpuLimit], ["RAM", r.memory, r.memoryLimit]] as const)
      .flatMap(([what, v, max]) => v != null && max && v / max >= 0.8 ? [`${r.name}: ${what} is at ${Math.round((v / max) * 100)}% of its limit.`] : [])),
  ];

  /** The figure for one provider and metric over the chosen dates. */
  function cell(p: Provider | undefined, m: Metric | undefined) {
    const reading = readingOf(p, m);
    if (!m || m.value === null) return { reading, text: READING_LABEL[reading], note: m?.note ?? p?.message?.replace(/^Not connected\.\s*/, "") };
    if (!custom) return { reading, text: fmt(m.value, m.unit), note: m.note };
    const s = summarize(m.key, within(m.series, start, end));
    return s ? { reading: s.value === 0 ? "zero" as const : reading, text: fmt(s.value, m.unit), note: m.note }
      : { reading: "unavailable" as const, text: "No data", note: "Nothing was returned for these dates." };
  }

  const windowDays = (id: string, m: Metric): Days => {
    // Saved daily totals, plus whatever this answer holds.
    const all = { ...rollup(m.series, 0, now), ...history[id] };
    return custom ? Object.fromEntries(Object.entries(all).filter(([d]) => d >= from && d <= to))
      : Object.fromEntries(Object.entries(all).filter(([d]) => preset === "30d" || Date.parse(d) >= now - (preset === "7d" ? 7 : 1) * DAY - DAY));
  };

  return <section className="mon">
    <div className="toolbar">
      <div className="segments" role="group" aria-label="Time range">
        {([["24h", "24 hours"], ["7d", "7 days"], ["30d", "30 days"], ["custom", "Custom"]] as const).map(([v, label]) =>
          <button type="button" key={v} aria-pressed={preset === v} onClick={() => setPreset(v)}>{label}</button>)}
      </div>
      {custom && <><input type="date" aria-label="From" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" aria-label="To" value={to} min={from} max={dayOf(now)} onChange={(e) => setTo(e.target.value)} /></>}
      <Button disabled={usage.busy} onClick={() => { void usage.refresh(); void inventory.refresh(); }}>{usage.busy ? "Syncing…" : "Sync now"}</Button>
      <Button onClick={() => setConnect(true)}>Usage keys</Button>
    </div>
    {connect && <Connections onClose={() => setConnect(false)} onSaved={() => void usage.reload()} />}
    {usage.error && <Notice>{usage.error}{data && " Showing earlier data."}</Notice>}
    {!data && !usage.error && <Skeleton lines={6} />}
    <FreeLimits accounts={inventory.listing?.accounts ?? []} />

    {data && <>
      <div className="mon-lanes">{HEADLINE.map(([name, source]) => <section key={name} aria-label={name}>
        <h2>{name}</h2>
        {PROVIDERS.filter(([id]) => source[id]).map(([id, label]) => {
          const p = find(id), m = p?.metrics.find((x) => x.key === source[id]), c = cell(p, m);
          return <div className="mon-read" key={id}>
            <span>{label}{m?.key === "cpu_p50" && " (CPU time per request, median)"}</span>
            <strong className={c.reading === "ok" || c.reading === "zero" || c.reading === "delayed" ? "" : "is-none"}>{c.text}</strong>
            {!custom && m?.limit && m.value !== null ? <meter min={0} max={m.limit} high={m.limit * 0.8} value={m.value} aria-label={`${label} ${name} of limit`} /> : null}
            <small className="muted">{READING_LABEL[c.reading]}{p?.updated_at && `, synced ${fmtWhen(p.updated_at)}`}{c.note && `. ${c.note}`}</small>
          </div>;
        })}
      </section>)}</div>

      {!!warnings.length && <details className="cc-problems" open><summary>Limit warnings ({warnings.length})</summary><ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul></details>}

      <h2>Provider comparison</h2>
      <div className="cc-scroll"><table className="cc-table mon-matrix">
        <thead><tr><th scope="col">Resource</th>{PROVIDERS.map(([id, label]) => <th scope="col" key={id}>{label}</th>)}</tr></thead>
        <tbody>{COVERAGE.map(([name, source]) => <tr key={name}><th scope="row">{name}</th>
          {PROVIDERS.map(([id, label]) => {
            const p = find(id), m = p?.metrics.find((x) => x.key === source[id]);
            if (!source[id]) return <td key={id} data-label={label}><span className="muted">Not collected</span></td>;
            const c = cell(p, m), last = m?.series.at(-1)?.[0];
            return <td key={id} data-label={label} title={c.note}>{c.text}{m?.value !== null && m && <small>{READING_LABEL[c.reading]}{last ? `, latest point ${fmtWhen(new Date(last).toISOString())}` : p?.updated_at ? `, synced ${fmtWhen(p.updated_at)}` : ""}</small>}</td>;
          })}</tr>)}</tbody>
      </table></div>

      <h2>History</h2>
      {!chosen ? <p className="muted">No provider has returned a time series yet.</p> : (() => {
        const grouped = group(chosen.metric.key, windowDays(chosen.id, chosen.metric), period);
        const points = preset === "24h" ? chosen.metric.series.map(([t, v]) => ({ label: fmtWhen(new Date(t).toISOString()), value: v })) : grouped;
        const total = COUNTERS.has(chosen.metric.key);
        return <>
          <div className="toolbar">
            <select aria-label="Metric" value={chosen.id} onChange={(e) => setPicked(e.target.value)}>{series.map((s) => <option key={s.id} value={s.id}>{s.provider.name}: {s.metric.label}</option>)}</select>
            {preset !== "24h" && <div className="segments" role="group" aria-label="Group history by">{(["day", "week", "month"] as const).map((v) =>
              <button type="button" key={v} aria-pressed={period === v} onClick={() => setPeriod(v)}>{v === "day" ? "Daily" : v === "week" ? "Weekly" : "Monthly"}</button>)}</div>}
            <Button onClick={usage.clearHistory}>Clear saved history</Button>
          </div>
          <Chart rows={points} unit={chosen.metric.unit} bars={total} label={chosen.metric.label} />
          {preset !== "24h" && !!grouped.length && <details><summary>Figures</summary><div className="cc-scroll"><table className="cc-table">
            <thead><tr><th>Period starting</th><th>{total ? "Total" : "Average"}</th><th>Highest reading</th><th>Days with data</th></tr></thead>
            <tbody>{[...grouped].reverse().map((g) => <tr key={g.label}><td data-label="Period"><div>{g.label}{g.part && <small>Partial</small>}</div></td><td data-label={total ? "Total" : "Average"}><div>{fmt(g.value, chosen.metric.unit)}</div></td><td data-label="Highest"><div>{fmt(g.peak, chosen.metric.unit)}</div></td><td data-label="Days"><div>{g.days}</div></td></tr>)}</tbody>
          </table></div></details>}
        </>;
      })()}

      <h2>Monthly quota and forecast</h2>
      <p className="muted">Enter your plan’s monthly limit in the unit shown. Limits and daily history stay in this browser. A forecast needs {MIN_FORECAST_DAYS} complete days and assumes the same daily average for the rest of the month.</p>
      {!quotas.length ? <p className="muted">No monthly totals are available yet.</p> : <div className="cc-scroll"><table className="cc-table">
        <thead><tr><th>Usage</th><th>This month</th><th>Your limit</th><th>Remaining</th><th>Month-end forecast</th></tr></thead>
        <tbody>{quotas.map(({ id, provider, metric, limit, m }) => <tr key={id}>
          <td data-label="Usage"><div>{provider.name}<small>{metric.label}</small></div></td>
          <td data-label="This month"><div>{m.covered ? fmt(m.used, metric.unit) : "No data"}<small>{m.covered} of {m.elapsed} days</small>{limit ? <meter min={0} max={limit} high={limit * 0.8} value={m.used} aria-label={`${metric.label} of monthly limit`} /> : null}</div></td>
          <td data-label="Your limit"><div><input type="number" min="0" step="any" className="mon-limit" aria-label={`Monthly limit for ${provider.name} ${metric.label}, ${metric.unit || "units"}`} defaultValue={limit ?? ""} key={`${id}:${limit ?? ""}`}
            onBlur={(e) => { const v = Number(e.target.value); usage.setLimit(id, v > 0 ? v : null); }} /><small>{metric.unit || "units"}</small></div></td>
          <td data-label="Remaining"><div>{m.remaining === null ? "Set a limit" : !m.covered ? "No data" : `${m.covered < m.elapsed ? "At most " : ""}${fmt(m.remaining, metric.unit)}`}</div></td>
          <td data-label="Forecast"><div>{m.forecast === null ? "Not enough history" : fmt(m.forecast, metric.unit)}</div></td>
        </tr>)}</tbody>
      </table></div>}
    </>}

    <Breakdown rows={rows} loading={!inventory.listing || inventory.syncing} error={inventory.error} />
    <Services rows={rows} readMetrics={inventory.readMetrics} />
    <p className="muted">Syncs every five minutes while this page is open. Dates are UTC.{custom && " The API returns the last 30 days. Older days appear in history only if this browser saved them."}</p>
  </section>;
}

function Breakdown({ rows, loading, error }: { rows: Row[]; loading: boolean; error: string }) {
  const [by, setBy] = useState<"provider" | "account" | "project">("account");
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const name = by === "provider" ? r.providerName : by === "account" ? `${r.providerName}: ${accountName(r)}` : `${r.project ?? "No project"} (${r.providerName})`;
    groups.set(name, [...(groups.get(name) ?? []), r]);
  }
  /** A sum over what reported, never a zero for what did not. */
  const total = (list: Row[], pick: (r: Row) => number | null | undefined, format: (v: number) => string) => {
    const got = list.flatMap((r) => pick(r) ?? []);
    return got.length ? <>{format(got.reduce((a, b) => a + b, 0))}<small>{got.length} reporting</small></> : <span className="muted">No data</span>;
  };
  return <>
    <h2>Resource breakdown</h2>
    <div className="toolbar"><div className="segments" role="group" aria-label="Break down by">{(["provider", "account", "project"] as const).map((v) =>
      <button type="button" key={v} aria-pressed={by === v} onClick={() => setBy(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}</div></div>
    {error && <Notice>{error}</Notice>}
    {!rows.length ? <p className="muted">{loading ? "Loading accounts…" : "No resources. Connect an account under Resources."}</p> : <div className="cc-scroll"><table className="cc-table">
      <thead><tr><th>Name</th><th>Services</th><th>CPU now</th><th>RAM now</th><th>Database storage</th><th>Volume storage</th><th>Last read</th></tr></thead>
      <tbody>{[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([name, list]) => {
        const times = list.flatMap((r) => r.metricsAt ?? r.lastSeenAt ?? []).sort();
        return <tr key={name}><td data-label="Name"><div>{name}</div></td><td data-label="Services"><div>{list.length}</div></td>
          <td data-label="CPU now"><div>{total(list, (r) => r.cpu, fmtCpu)}</div></td><td data-label="RAM now"><div>{total(list, (r) => r.memory, fmtBytes)}</div></td>
          <td data-label="Database storage"><div>{total(list, (r) => r.kind === "D1 database" ? r.sizeBytes : null, fmtBytes)}</div></td>
          <td data-label="Volume storage"><div>{total(list, (r) => r.kind === "volume" ? r.sizeBytes : null, fmtBytes)}</div></td>
          <td data-label="Last read"><div>{times[0] ? fmtWhen(times[0]) : "Never"}</div></td></tr>;
      })}</tbody>
    </table></div>}
  </>;
}

function Services({ rows, readMetrics }: { rows: Row[]; readMetrics: (account: string, resource: string) => Promise<void> }) {
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState("");
  const [all, setAll] = useState(false);
  const list = rows.filter((r) => r.metricsSupported).sort((a, b) => (b.memory ?? -1) - (a.memory ?? -1) || a.name.localeCompare(b.name));
  if (!list.length) return null;
  const level = (v: number | null | undefined, max: number | null | undefined, format: (v: number) => string) =>
    v == null ? <span className="muted">Unavailable</span> : <>{v === 0 ? "0 (zero usage)" : format(v)}
      {max ? <><meter min={0} max={max} high={max * 0.8} value={v} /><small>{Math.round((v / max) * 100)}% of {format(max)}</small></> : <small>No limit reported</small>}</>;
  async function read(r: Row) {
    setBusy(rowKey(r)); setFailed("");
    try { await readMetrics(r.account.id, r.id); } catch (e) { setFailed(`${r.name}: ${(e as Error).message}`); }
    setBusy("");
  }
  return <>
    <h2>Services by memory use</h2>
    {failed && <Notice>{failed}</Notice>}
    <div className="cc-scroll"><table className="cc-table">
      <thead><tr><th>Service</th><th>RAM</th><th>CPU</th><th>Last read</th><th /></tr></thead>
      <tbody>{(all ? list : list.slice(0, 10)).map((r) => <tr key={rowKey(r)}>
        <td data-label="Service"><div>{r.name}<small>{r.providerName}, {accountName(r)}</small></div></td>
        <td data-label="RAM"><div>{level(r.memory, r.memoryLimit, fmtBytes)}</div></td><td data-label="CPU"><div>{level(r.cpu, r.cpuLimit, fmtCpu)}</div></td>
        <td data-label="Last read"><div>{r.metricsAt ? fmtWhen(r.metricsAt) : "Not read yet"}<small>{r.sync === "stale" ? "Delayed. " : ""}{r.metricsNote}</small></div></td>
        <td><Button disabled={!!busy} onClick={() => void read(r)}>{busy === rowKey(r) ? "Reading…" : "Read now"}</Button></td>
      </tr>)}</tbody>
    </table></div>
    {list.length > 10 && <Button onClick={() => setAll(!all)}>{all ? "Show top 10" : `Show all ${list.length}`}</Button>}
  </>;
}
