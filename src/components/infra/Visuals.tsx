"use client";
import { useState } from "react";
import { fmtWhen } from "@/lib/format";
import { STATUS_LABEL, fmtBytes, fmtCpu, rowKey, usage, type Row, type Status } from "@/lib/infra/inventory";
import type { Operation } from "@/lib/infra/operations";
import { Modal } from "../library";
import { Button } from "../ui";
import type { Start } from "./Operations";
import { Details } from "./ResourceTable";

type Read = (accountId: string, resourceId: string) => Promise<void>;
const STATUSES = Object.keys(STATUS_LABEL) as Status[];

/** One stacked bar per group, coloured by status. */
function StatusBars({ title, rows, by }: { title: string; rows: Row[]; by: (r: Row) => string }) {
  const names = [...new Set(rows.map(by))].sort();
  return <figure className="vz-panel"><figcaption>{title}</figcaption>
    {names.map((name) => {
      const mine = rows.filter((r) => by(r) === name);
      return <div className="vz-row" key={name}><span>{name}</span>
        <div className="vz-track">{STATUSES.map((s) => { const n = mine.filter((r) => r.status === s).length; return n ? <i key={s} className={`vz-${s}`} style={{ flexGrow: n }} title={`${STATUS_LABEL[s]}: ${n}`} /> : null; })}</div>
        <b>{mine.length}</b></div>;
    })}
  </figure>;
}

export function Summary({ rows }: { rows: Row[] }) {
  if (!rows.length) return null;
  return <>
    <ul className="vz-tiles"><li><b>{rows.length}</b><span>Services</span></li>{STATUSES.map((st) => { const n = rows.filter((r) => r.status === st).length; return n ? <li key={st}><b>{n}</b><span><i className={`vz-${st}`} />{STATUS_LABEL[st]}</span></li> : null; })}</ul>
    <div className="vz-summary"><StatusBars title="By provider" rows={rows} by={(r) => r.providerName} /><StatusBars title="By account" rows={rows} by={(r) => r.account.label} /></div>
  </>;
}

export function ServiceCards({ rows, readMetrics, operations, start }: { rows: Row[]; readMetrics: Read; operations: Operation[]; start: Start }) {
  const [open, setOpen] = useState("");
  const chosen = rows.find((r) => rowKey(r) === open);
  return <>
    <ul className="vz-cards">{rows.map((r) => <li key={rowKey(r)} className="vz-card">
      <button type="button" className="vz-open" onClick={() => setOpen(rowKey(r))}>
        <strong>{r.name}</strong>
        <small>{r.providerName}, {r.kind}</small>
        <span className="vz-status"><i className={`vz-${r.status}`} />{STATUS_LABEL[r.status]}</span>
        <small>{r.account.label}{r.deployedAt && `, deployed ${fmtWhen(r.deployedAt)}`}</small>
      </button>
      <div className="vz-actions">
        {r.sync !== "missing" && <Button onClick={() => setOpen(rowKey(r))}>Start / suspend</Button>}
        {r.url && <a href={r.url} target="_blank" rel="noreferrer">Open site</a>}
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
