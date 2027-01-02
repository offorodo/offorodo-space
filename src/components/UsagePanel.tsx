"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useStored } from "./useStored";
import { apiFetch } from "@/lib/api/client";
import type { Metric, Provider } from "@/lib/infra/monitor";
import { bytes, type Usage } from "@/lib/stats";

const amount = (v: number, unit: string) => /^bytes$/i.test(unit) ? bytes(v) : `${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}${unit && unit !== "count" ? ` ${unit}` : ""}`;

function Meter({ label, value, limit, unit }: Pick<Metric, "label" | "value" | "limit" | "unit">) {
  const used = value !== null && limit ? value / limit : null;
  return <div className="ov-use">
    <p><span>{label}</span><strong>{value === null ? "Not reported" : amount(value, unit)}{limit ? <small> of {amount(limit, unit)}</small> : null}</strong></p>
    {used !== null && <><progress className={used >= 0.8 ? "hot" : ""} max={1} value={Math.min(used, 1)} aria-label={label} />
      <small>{amount(Math.max(0, limit! - value!), unit)} left, {(used * 100).toFixed(used < 0.01 ? 2 : 0)}% used</small></>}
  </div>;
}

export function UsagePanel() {
  const [providers, setProviders] = useStored<Provider[] | null | undefined>("usage:providers", undefined);
  const [store, setStore] = useStored<Usage | null | undefined>("usage:storage", undefined);

  useEffect(() => {
    const c = new AbortController();
    const fail = <T,>(set: (v: (saved: T | null | undefined) => T | null) => void) => () => { if (!c.signal.aborted) set((saved) => saved ?? null); };
    apiFetch<{ data: { providers: Provider[] } }>("/api/v1/infrastructure?range=30d", { signal: c.signal, timeoutMs: 45_000 }).then((r) => setProviders(r.data.providers), fail(setProviders));
    apiFetch<{ data: Usage }>("/api/v1/reading/usage", { signal: c.signal }).then((r) => setStore(r.data), fail(setStore));
    return () => c.abort();
  }, []);

  return <section className="ov-card ov-full">
    <div className="ov-head"><h2>Hosting usage</h2><Link href="/infrastructure">Details</Link></div>
    <div className="ov-usage">
      <div><h3>Storage</h3>
        {store === undefined ? <p className="muted">Loading…</p> : store === null ? <p className="muted">Storage could not load.</p> : <>
          <Meter label="Vercel Blob, saved articles" value={store.used} limit={store.limit} unit="bytes" />
          <Meter label="Cloudflare D1 database" value={store.database_used} limit={store.database_limit} unit="bytes" />
        </>}
      </div>
      {["vercel", "cloudflare"].map((id) => {
        const p = providers?.find((x) => x.id === id);
        return <div key={id}><h3>{id === "vercel" ? "Vercel" : "Cloudflare API"}</h3>
          {providers === undefined ? <p className="muted">Loading…</p> : !p?.metrics.length ? <p className="muted">{p?.message ?? "No usage reported."}</p> : p.metrics.map((m) => <Meter key={m.key + m.label} label={m.label} value={m.value} limit={m.limit} unit={m.unit} />)}
        </div>;
      })}
    </div>
  </section>;
}
