"use client";
import { Fragment, useEffect, useState } from "react";
import { fmtWhen } from "@/lib/format";
import { STATUS_LABEL, SYNC_LABEL, accountName, fmtBytes, fmtCpu, groupName, rowKey, usage, type Group, type Row, type Sort } from "@/lib/infra/inventory";
import type { Operation } from "@/lib/infra/operations";
import { Button } from "../ui";
import { ResourceOperations, type Start } from "./Operations";

const Link = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;
const shortRepo = (url: string) => url.replace(/^https:\/\/(github\.com\/)?/, "");
type ReadMetrics = (accountId: string, resourceId: string) => Promise<void>;

type Ops = { operations: Operation[]; start: Start };

export function ResourceTable({ rows, sort, group, readMetrics, operations, start }: { rows: Row[]; sort: Sort; group: Group; readMetrics: ReadMetrics } & Ops) {
  const [open, setOpen] = useState<string[]>([]);
  return <div className="cc-scroll"><table className="cc-table">
    <thead><tr><th scope="col">Resource</th><th scope="col">Project</th><th scope="col">Account</th><th scope="col">Status</th><th scope="col">Source and links</th></tr></thead>
    <tbody>{rows.map((r, i) => {
      const key = rowKey(r), expanded = open.includes(key), name = groupName(r, group);
      return <Fragment key={key}>
        {group && (i === 0 || groupName(rows[i - 1], group) !== name) && <tr className="cc-group"><th scope="colgroup" colSpan={5}>{name}</th></tr>}
        <tr>
          <td data-label="Resource">
            <button type="button" className="cc-expand" aria-expanded={expanded} onClick={() => setOpen(expanded ? open.filter((k) => k !== key) : [...open, key])}>{r.name}</button>
            <small>{r.kind}{r.environment && `, ${r.environment}`}</small>
            {sort === "memory" && <small>Memory: {usage(r.memory, r.memoryLimit, fmtBytes)}</small>}
            {sort === "cpu" && <small>CPU: {usage(r.cpu, r.cpuLimit, fmtCpu)}</small>}
          </td>
          <td data-label="Project">{r.project ?? <span className="muted">None</span>}</td>
          <td data-label="Account">{accountName(r)}<small>{r.providerName}</small></td>
          <td data-label="Status">
            <span className={`cc-status is-${r.status}`}>{STATUS_LABEL[r.status]}</span>
            {r.detail.toLowerCase() !== STATUS_LABEL[r.status].toLowerCase() && <small>{r.detail}</small>}
            {r.sync && r.sync !== "current" && <small className="cc-warn">{SYNC_LABEL[r.sync]}</small>}
          </td>
          <td data-label="Links">
            {r.repo && <small><Link href={r.repo}>{shortRepo(r.repo)}</Link>{r.branch && ` on ${r.branch}`}</small>}
            {r.domains?.map((d) => <small key={d}><Link href={`https://${d}`}>{d}</Link></small>)}
            <span className="cc-links">
              {r.url && <Link href={r.url}>Open site</Link>}
              {r.dashboardUrl && <Link href={r.dashboardUrl}>Dashboard</Link>}
              {!r.url && !r.dashboardUrl && <span className="muted">No links</span>}
            </span>
          </td>
        </tr>
        {expanded && <tr className="cc-detail"><td colSpan={5}><Details row={r} readMetrics={readMetrics} operations={operations} start={start} /></td></tr>}
      </Fragment>;
    })}</tbody>
  </table></div>;
}

function Details({ row: r, readMetrics, operations, start }: { row: Row; readMetrics: ReadMetrics } & Ops) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function read() {
    setBusy(true); setError("");
    try { await readMetrics(r.account.id, r.id); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  // Opening a resource with no recent reading fetches one.
  useEffect(() => {
    if (r.metricsSupported && r.sync !== "missing" && (!r.metricsAt || Date.now() - Date.parse(r.metricsAt) > 300_000)) void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const when = (v?: string | null) => v ? fmtWhen(v) : null;
  const facts: [string, React.ReactNode][] = [
    ["Resource ID", r.id], ["Production URL", r.url && <Link href={r.url}>{r.url}</Link>],
    ["Custom domains", r.domains?.join(", ")], ["Repository", r.repo && <Link href={r.repo}>{r.repo}</Link>], ["Branch", r.branch],
    ["Image", r.source], ["Environment", r.environment], ["Region", r.region], ["Plan", r.plan],
    ["Stored size", r.sizeBytes == null ? null : fmtBytes(r.sizeBytes)],
    ["Created", when(r.createdAt)], ["Last activity", when(r.updatedAt)], ["Last deployment", when(r.deployedAt)],
    ["Last seen", r.sync && r.sync !== "current" ? when(r.lastSeenAt) : null],
    ["Provider dashboard", r.dashboardUrl && <Link href={r.dashboardUrl}>Open in {r.providerName}</Link>],
  ];
  return <>
    {r.sync !== "missing" && <ResourceOperations row={r} operations={operations} start={start} />}
    <dl className="cc-facts">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {r.metricsSupported ? <div>
      <dl className="cc-facts">
        <div><dt>CPU</dt><dd>{usage(r.cpu, r.cpuLimit, fmtCpu)}</dd></div>
        <div><dt>RAM</dt><dd>{usage(r.memory, r.memoryLimit, fmtBytes)}</dd></div>
      </dl>
      <p className="muted">{r.metricsAt ? `Read ${fmtWhen(r.metricsAt)}. ` : ""}{error || r.metricsNote}</p>
      <Button disabled={busy || r.sync === "missing"} onClick={() => void read()}>{busy ? "Reading…" : "Read usage now"}</Button>
    </div> : <p className="muted">CPU and RAM readings aren’t available for this resource.</p>}
    {!!r.deployments?.length && <>
      <h3>Recent deployments</h3>
      <ul className="cc-deploys">{r.deployments.map((d) => <li key={d.id}><span>{d.status || "status not reported"}</span><span className="muted">{when(d.at)}</span></li>)}</ul>
    </>}
  </>;
}
