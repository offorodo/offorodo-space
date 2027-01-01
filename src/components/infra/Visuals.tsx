"use client";
import { useState } from "react";
import { fmtWhen } from "@/lib/format";
import { STATUS_LABEL, fmtBytes, fmtCpu, rowKey, usage, type Row } from "@/lib/infra/inventory";
import type { Operation } from "@/lib/infra/operations";
import { Icon, IconButton, type IconName } from "../icons";
import { Card, CopyButton, Modal } from "../library";
import { Button } from "../ui";
import type { Start } from "./Operations";
import { Details } from "./ResourceTable";

type Read = (accountId: string, resourceId: string) => Promise<void>;

const IconLink = ({ href, icon, label }: { href: string; icon: IconName; label: string }) =>
  <a href={href} target="_blank" rel="noreferrer" title={label} aria-label={label}><Icon name={icon} /></a>;

export function ServiceCards({ rows, readMetrics, operations, start }: { rows: Row[]; readMetrics: Read; operations: Operation[]; start: Start }) {
  const [open, setOpen] = useState("");
  const chosen = rows.find((r) => rowKey(r) === open);
  return <>
    <ul className="tiles">{rows.map((r) => <Card key={rowKey(r)} title={r.name} onOpen={() => setOpen(rowKey(r))}
      // A suspended or failed service would only show the provider's error page.
      url={r.status === "suspended" || r.status === "failed" ? null : r.url}
      sub={<><span className={`cc-pill is-${r.status}`}>{STATUS_LABEL[r.status]}</span> · {r.providerName} · {r.kind}</>}>
      {r.sync !== "missing" && <IconButton icon={r.status === "suspended" ? "play" : "power"} label={r.status === "suspended" ? "Resume" : "Service controls"} onClick={() => setOpen(rowKey(r))} />}
      {r.url && <IconLink href={r.url} icon="globe" label="Visit site" />}
      {r.dashboardUrl && <IconLink href={r.dashboardUrl} icon="dashboard" label={`${r.providerName} dashboard`} />}
      {r.url && <CopyButton text={r.url} label="Copy link" icon="link" />}
    </Card>)}</ul>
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
