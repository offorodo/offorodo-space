"use client";
import { useState } from "react";
import { fmtWhen } from "@/lib/format";
import { STATUS_LABEL, fmtBytes, fmtCpu, rowKey, usage, type Row } from "@/lib/infra/inventory";
import type { Operation } from "@/lib/infra/operations";
import { Modal } from "../library";
import { Shot } from "../Shot";
import { Button } from "../ui";
import type { Start } from "./Operations";
import { Details } from "./ResourceTable";

type Read = (accountId: string, resourceId: string) => Promise<void>;

const ART = {
  data: "M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3",
  code: "M9 7l-5 5 5 5M15 7l5 5-5 5",
  web: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
};
const artFor = (kind: string) => /database|postgres|redis|key.?value|d1|kv|r2|bucket|storage|volume|disk/i.test(kind) ? ART.data
  : /worker|function|cron|job|workflow/i.test(kind) ? ART.code : ART.web;

/** A screenshot of the running site; otherwise a drawing of what kind of service it is. */
function Cover({ row: r }: { row: Row }) {
  const art = <span className="cc-art"><svg viewBox="0 0 24 24"><path d={artFor(r.kind)} /></svg></span>;
  // Only live sites are captured: a suspended or failed one would show the provider's error page.
  return <span className="cc-cover" aria-hidden="true">{r.url && r.status === "live" ? <Shot url={r.url} fallback={art} /> : art}</span>;
}

export function ServiceCards({ rows, readMetrics, operations, start }: { rows: Row[]; readMetrics: Read; operations: Operation[]; start: Start }) {
  const [open, setOpen] = useState("");
  const chosen = rows.find((r) => rowKey(r) === open);
  return <>
    <ul className="cc-grid cc-services">{rows.map((r) => <li key={rowKey(r)} className="cc-service">
      <Cover row={r} />
      {/* Stretched over the whole card, under the quick actions. */}
      <button type="button" className="cc-hit" aria-haspopup="dialog" aria-label={`Manage ${r.name}, ${STATUS_LABEL[r.status]}`} onClick={() => setOpen(rowKey(r))} />
      <div className="cc-quick">
        {r.sync !== "missing" && <button type="button" onClick={() => setOpen(rowKey(r))}>{r.status === "suspended" ? "Resume" : "Controls"}</button>}
        {r.url && <a href={r.url} target="_blank" rel="noreferrer">Visit ↗</a>}
        {r.dashboardUrl && <a href={r.dashboardUrl} target="_blank" rel="noreferrer">Dashboard ↗</a>}
      </div>
      <div className="cc-card-body">
        <span className="cc-card-head"><strong>{r.name}</strong><span className={`cc-pill is-${r.status}`}>{STATUS_LABEL[r.status]}</span></span>
        <span className="muted">{r.providerName} · {r.kind}</span>
        <span className="muted">{r.account.label}{r.deployedAt && ` · ${fmtWhen(r.deployedAt)}`}</span>
      </div>
    </li>)}</ul>
    {chosen && <Modal title={chosen.name} onClose={() => setOpen("")}><Details row={chosen} readMetrics={readMetrics} operations={operations} start={start} /></Modal>}
  </>;
}

const METRICS = {
  memory: { label: "Memory", get: (r: Row) => r.memory, limit: (r: Row) => r.memoryLimit, fmt: fmtBytes },
  cpu: { label: "CPU", get: (r: Row) => r.cpu, limit: (r: Row) => r.cpuLimit, fmt: fmtCpu },
  size: { label: "Stored size", get: (r: Row) => r.sizeBytes, limit: () => null, fmt: fmtBytes },
};

/** Ranks services by one reported number. Services without a reading are counted, never drawn as zero. */
export function Compare({ rows, readMetrics }: { rows: Row[]; readMetrics: Read }) {
  const [key, setKey] = useState<keyof typeof METRICS>("memory");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(0);
  const m = METRICS[key];
  const known = rows.filter((r) => m.get(r) != null).sort((a, b) => m.get(b)! - m.get(a)!);
  const max = Math.max(1e-9, ...known.map((r) => m.get(r)!));
  const readable = rows.filter((r) => r.metricsSupported && r.sync !== "missing").slice(0, 20);
  async function readAll() {
    setBusy(true); let errors = 0;
    for (const r of readable) { try { await readMetrics(r.account.id, r.id); } catch { errors++; } }
    setFailed(errors); setBusy(false);
  }
  return <>
    <div className="toolbar">
      <div className="segments" role="group" aria-label="Compare by">{(Object.keys(METRICS) as (keyof typeof METRICS)[]).map((k) => <button type="button" key={k} aria-pressed={k === key} onClick={() => setKey(k)}>{METRICS[k].label}</button>)}</div>
      <Button disabled={busy || !readable.length} onClick={() => void readAll()}>{busy ? "Reading…" : `Read usage (${readable.length})`}</Button>
    </div>
    <figure className="vz-panel">
      {known.map((r) => <div className="vz-row" key={rowKey(r)}><span>{r.name}</span>
        <div className="vz-track"><i className="vz-bar" style={{ width: `${(m.get(r)! / max) * 100}%` }} /></div>
        <b>{usage(m.get(r), m.limit(r), m.fmt)}</b></div>)}
      {!known.length && <p className="muted">No {m.label.toLowerCase()} readings yet.</p>}
    </figure>
    <p className="muted">{rows.length - known.length} of {rows.length} services have no {m.label.toLowerCase()} reading.{failed > 0 && ` ${failed} could not be read.`}</p>
  </>;
}
