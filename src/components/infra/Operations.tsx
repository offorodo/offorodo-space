"use client";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { fmtWhen } from "@/lib/format";
import { accountName, type Row } from "@/lib/infra/inventory";
import { OPERATION_LABEL, confirmPhrase, isLifecycleAction, isRunning, type Action, type Capabilities, type Operation, type Request } from "@/lib/infra/operations";
import { Modal } from "../library";
import { Button, Notice } from "../ui";

export type Start = (request: Request) => Promise<Operation>;

export const State = ({ operation: o }: { operation: Operation }) => <span className={`cc-op is-${o.state}`}>{OPERATION_LABEL[o.state]}</span>;
const what = (o: Operation) => `${o.action_label}: ${o.service}${o.environment ? ` (${o.environment})` : ""}`;

/** Live state and the actions the provider allows for one resource. */
export function ResourceOperations({ row, operations, start }: { row: Row; operations: Operation[]; start: Start }) {
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [chosen, setChosen] = useState<Action | null>(null);
  const mine = operations.filter((o) => o.account_id === row.account.id && o.resource_id === row.id);
  const running = mine.find(isRunning);
  // Read again once an operation on this resource finishes.
  const done = mine.filter((o) => !isRunning(o)).length;
  // Provider capabilities define which lifecycle controls are actually available.
  const lifecycle = capabilities?.actions.filter(isLifecycleAction) ?? [];
  const otherActions = capabilities?.actions.filter((a) => !isLifecycleAction(a)) ?? [];

  const read = useCallback(async () => {
    setLoading(true); setError("");
    try {
      setCapabilities((await apiFetch<{ data: Capabilities }>(`/api/v1/infrastructure/accounts/${row.account.id}/actions?resource=${encodeURIComponent(row.id)}`, { timeoutMs: 45_000 })).data);
    } catch (e) { setCapabilities(null); setError((e as Error).message); }
    setLoading(false);
  }, [row.account.id, row.id]);
  useEffect(() => { void read(); }, [read, done]);
  const close = useCallback(() => setChosen(null), []);

  return <section className="cc-ops cc-system-control">
    <header className="cc-control-head">
      <div className="cc-control-mark" aria-hidden="true">⌘</div>
      <div className="cc-control-title">
        <span className="cc-eyebrow">RESOURCE MANAGEMENT</span>
        <h3>System Control</h3>
        <p className="muted">Manage this service securely, using actions supported by its provider.</p>
      </div>
    </header>
    {loading && !capabilities ? <p className="muted" aria-busy="true">Asking {row.providerName} what is possible</p>
      : error ? <><p className="cc-warn">{error}</p><Button onClick={() => void read()}>Try again</Button></>
      : capabilities && <>
        <div className="cc-health-card"><span className="cc-health-dot" /><div><span className="cc-eyebrow">LIVE PROVIDER STATUS</span><strong>{capabilities.health}</strong></div><span className="cc-health-caption">{row.providerName}</span></div>
        {!!lifecycle.length && <>
          <div className="cc-control-group"><div className="cc-group-heading"><h4>Power &amp; availability</h4><span>Service lifecycle</span></div>
          <div className="cc-actions cc-control-actions">{lifecycle.map((a) => <Button key={a.id} className={a.risk === "destructive" ? "cc-danger" : ""} disabled={!!running || loading} onClick={() => setChosen(a)}>{a.label}</Button>)}</div></div>
        </>}
        {!!otherActions.length && <>
          <div className="cc-control-group"><div className="cc-group-heading"><h4>Deploy &amp; maintenance</h4><span>Build &amp; operations</span></div>
          <div className="cc-actions cc-control-actions">{otherActions.map((a) => <Button key={a.id} className={a.risk === "destructive" ? "cc-danger" : ""} disabled={!!running || loading} onClick={() => setChosen(a)}>{a.label}</Button>)}</div></div>
        </>}
        <div className="cc-control-footer"><span className="muted">Actions are verified against live provider capabilities.</span><Button disabled={loading} onClick={() => void read()}>{loading ? "Checking…" : "↻ Refresh status"}</Button></div>
        {capabilities.notes.map((n) => <p className="muted cc-help" key={n}>{n}</p>)}
      </>}
    {mine.slice(0, 3).map((o) => <p key={o.id} className="cc-help" role="status"><State operation={o} /> {o.action_label}, {fmtWhen(o.created_at)}. {o.message}</p>)}
    {chosen && capabilities && <Confirm row={row} action={chosen} capabilities={capabilities} start={start} onClose={close} />}
  </section>;
}

function Confirm({ row, action, capabilities, start, onClose }: { row: Row; action: Action; capabilities: Capabilities; start: Start; onClose: () => void }) {
  const { target } = capabilities;
  // One key per dialog, so a repeated submit can never run the operation twice.
  const [key] = useState(() => crypto.randomUUID());
  const [params, setParams] = useState<Record<string, string>>(() => Object.fromEntries((action.params ?? []).map((p) => [p.name, p.options?.[0]?.value ?? ""])));
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const phrase = confirmPhrase(action, target);
  const facts = [["Provider", row.providerName], ["Account", target.workspace && target.workspace !== target.account ? accountName(row) : target.account],
    ["Project", target.project ?? "None"], ["Service", target.service], ["Environment", target.environment]];

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { await start({ account: row.account.id, resource: row.id, action: action.id, key, params, ...(phrase ? { confirm: typed } : {}) }); onClose(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return <Modal title={action.label} onClose={onClose}>
    {error && <Notice>{error}</Notice>}
    <dl className="cc-facts">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <p className={action.risk === "destructive" ? "cc-warn" : "muted"}>{action.effect}</p>
    <form onSubmit={submit}>
      {action.params?.map((p) => <label className="field" key={p.name}><span>{p.label}</span>
        {p.options
          ? <select value={params[p.name]} onChange={(e) => setParams({ ...params, [p.name]: e.target.value })}>{p.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          : <input className="input" required maxLength={50} value={params[p.name]} onChange={(e) => setParams({ ...params, [p.name]: e.target.value })} />}
      </label>)}
      {phrase && <label className="field"><span>Type <strong>{phrase}</strong> to confirm</span>
        <input className="input" autoComplete="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>}
      <div className="dialog-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button primary type="submit" disabled={busy || (!!phrase && typed !== phrase)}>{busy ? "Sending…" : action.label}</Button>
      </div>
    </form>
  </Modal>;
}

/** Progress for running operations and the results of this visit's ones. */
export function Progress({ operations }: { operations: Operation[] }) {
  const [since] = useState(() => Date.now() - 60_000);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const shown = operations.filter((o) => (isRunning(o) || Date.parse(o.updated_at) > since) && !dismissed.includes(o.id)).slice(0, 5);
  if (!shown.length) return null;
  return <ul className="cc-accounts" aria-label="Operation progress" aria-live="polite">{shown.map((o) => <li key={o.id}>
    <div className="cc-grow">
      <strong>{what(o)}</strong> <span className="muted">{o.account_label}</span>
      <p><State operation={o} /> <span className="muted">{o.message}</span></p>
      {isRunning(o) && <progress className="cc-progress" aria-label={what(o)} />}
    </div>
    {!isRunning(o) && <Button onClick={() => setDismissed([...dismissed, o.id])}>Dismiss</Button>}
  </li>)}</ul>;
}

export function AuditLog({ operations, loaded, error, refreshing, refresh }: { operations: Operation[]; loaded: boolean; error: string; refreshing: boolean; refresh: () => Promise<void> }) {
  if (!loaded) return <p className="muted" aria-busy="true">Loading the operation log</p>;
  return <>
    <div className="toolbar">
      <p className="muted">Provider-confirmed operation history</p>
      <Button onClick={() => void refresh()} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh log"}</Button>
    </div>
    {error && <Notice>{error}</Notice>}
    {!operations.length && !error && <p className="muted">No operations yet. Open a resource in Overview to run one.</p>}
    {!!operations.length && <div className="cc-scroll"><table className="cc-table">
      <thead><tr><th scope="col">Operation</th><th scope="col">Project</th><th scope="col">Account</th><th scope="col">Result</th><th scope="col">When</th></tr></thead>
      <tbody>{operations.map((o) => <tr key={o.id}>
        <td data-label="Operation">{what(o)}{o.params.choice && <small>{o.params.choice}</small>}</td>
        <td data-label="Project">{o.project ?? <span className="muted">None</span>}</td>
        <td data-label="Account">{o.account_label}<small>{o.provider}</small></td>
        <td data-label="Result"><State operation={o} /><small>{o.message}</small></td>
        <td data-label="When">{fmtWhen(o.created_at)}</td>
      </tr>)}</tbody>
    </table></div>}
  </>;
}
