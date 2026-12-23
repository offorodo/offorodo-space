"use client";
import { useEffect, useState } from "react";
import { fmtWhen } from "@/lib/format";
import { accountName, fmtBytes, fmtCpu, usage, type Row } from "@/lib/infra/inventory";
import type { Operation } from "@/lib/infra/operations";
import { Button } from "../ui";
import { ResourceOperations, type Start } from "./Operations";

const Link = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;
type ReadMetrics = (accountId: string, resourceId: string) => Promise<void>;

type Ops = { operations: Operation[]; start: Start };

export function Details({ row: r, readMetrics, operations, start }: { row: Row; readMetrics: ReadMetrics } & Ops) {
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
      ];
  return <>
    <p className="muted cc-sheet-meta">{r.providerName} · {r.kind} · {accountName(r)}</p>
    {(r.url || r.dashboardUrl) && <div className="cc-links">
      {r.url && <Link href={r.url}>Open site ↗</Link>}
      {r.dashboardUrl && <Link href={r.dashboardUrl}>{r.providerName} dashboard ↗</Link>}
    </div>}
    {r.sync !== "missing" && <ResourceOperations row={r} operations={operations} start={start} />}
    {r.metricsSupported && <section className="cc-block">
      <h3>Usage</h3>
      <dl className="cc-facts">
        <div><dt>CPU</dt><dd>{usage(r.cpu, r.cpuLimit, fmtCpu)}</dd></div>
        <div><dt>RAM</dt><dd>{usage(r.memory, r.memoryLimit, fmtBytes)}</dd></div>
      </dl>
      <p className="muted">{r.metricsAt ? `Read ${fmtWhen(r.metricsAt)}. ` : ""}{error || r.metricsNote}</p>
      <Button disabled={busy || r.sync === "missing"} onClick={() => void read()}>{busy ? "Reading…" : "Read usage now"}</Button>
    </section>}
    <details className="cc-block"><summary>Details and deployments</summary>
      <dl className="cc-facts">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {!!r.deployments?.length && <ul className="cc-deploys">{r.deployments.map((d) => <li key={d.id}><span>{d.status || "status not reported"}</span><span className="muted">{when(d.at)}</span></li>)}</ul>}
    </details>
  </>;
}
