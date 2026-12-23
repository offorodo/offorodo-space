"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { fmtWhen } from "@/lib/format";
import { STATE_LABEL, STATUS_LABEL, filterRows, rowsOf, stateOf, type Account, type Row, type Status } from "@/lib/infra/inventory";
import { InfraPanel } from "../InfraPanel";
import { toast } from "../toast";
import { Button, Empty, Notice, Skeleton } from "../ui";
import { AccountForm } from "./AccountForm";
import { useInventory } from "./useInventory";

export function ControlCenter() {
  const params = useSearchParams();
  const router = useRouter();
  const usage = params.get("tab") === "usage";
  return <section>
    <h1>Infrastructure Control Center</h1>
    <div className="segments cc-tabs" role="group" aria-label="View">
      <button type="button" aria-pressed={!usage} onClick={() => router.replace("/infrastructure")}>Overview</button>
      <button type="button" aria-pressed={usage} onClick={() => router.replace("/infrastructure?tab=usage")}>Usage</button>
    </div>
    {usage ? <InfraPanel /> : <Overview />}
  </section>;
}

function Overview() {
  const params = useSearchParams();
  const router = useRouter();
  const { listing, snapshots, error, refresh, save, remove } = useInventory();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [project, setProject] = useState("");
  const [form, setForm] = useState<{ account?: Account } | null>(null);
  const provider = params.get("provider") ?? "";
  const account = params.get("account") ?? "";

  if (error) return <><Notice>{error}</Notice><Button onClick={() => void refresh()}>Try again</Button></>;
  if (!listing) return <div aria-busy="true"><p className="muted">Loading accounts</p><Skeleton lines={5} /></div>;

  const go = (query: string) => { setProject(""); router.replace(`/infrastructure${query}`, { scroll: false }); };
  const clear = () => { setQ(""); setStatus(""); go(""); };
  const inScope = listing.accounts.filter((a) => (!provider || a.provider === provider) && (!account || a.id === account));
  const all = rowsOf(listing, snapshots);
  const scoped = filterRows(all, { q: "", status: "", project: "", provider, account });
  const shown = filterRows(all, { q, status, project, provider, account });
  const projects = [...new Set(scoped.flatMap((r) => r.project ?? []))].sort();
  const loading = inScope.some((a) => !snapshots[a.id]);
  const nameOf = (id: string) => listing.providers.find((p) => p.id === id)?.name ?? id;

  async function disconnect(a: Account) {
    if (!window.confirm(`Disconnect ${a.label}? Its saved keys are deleted. Nothing changes at ${nameOf(a.provider)}.`)) return;
    try { await remove(a.id); go(""); toast("Account disconnected"); }
    catch (e) { toast((e as Error).message); }
  }

  return <>
    <div className="toolbar">
      <input className="input find" type="search" aria-label="Search all infrastructure" placeholder="Search every account, project and service" value={q} onChange={(e) => setQ(e.target.value)} />
      <Button onClick={() => void refresh()} disabled={loading}>{loading ? "Loading…" : "Refresh"}</Button>
      <Button primary disabled={!listing.ready} onClick={() => setForm({})}>Connect account</Button>
    </div>
    {!listing.ready && <Notice>Set SECRETS_KEY on the API Worker to connect accounts.</Notice>}

    <div className="cc">
      <nav className="cc-nav" aria-label="Providers and accounts">
        <button type="button" aria-current={!provider && !account ? "true" : undefined} onClick={() => go("")}><span>All providers</span></button>
        {listing.providers.map((p) => {
          const owned = listing.accounts.filter((a) => a.provider === p.id);
          const state = stateOf(owned, snapshots);
          return <div key={p.id}>
            <button type="button" aria-current={provider === p.id && !account ? "true" : undefined} onClick={() => go(`?provider=${p.id}`)}>
              <span>{p.name}</span><small className={`cc-state is-${state}`}>{STATE_LABEL[state]}</small>
            </button>
            {owned.map((a) => <button type="button" className="cc-sub" key={a.id} aria-current={account === a.id ? "true" : undefined} onClick={() => go(`?account=${a.id}`)}><span>{a.label}</span></button>)}
          </div>;
        })}
      </nav>

      <div className="cc-body">
        {!inScope.length ? <Empty title={provider ? `${nameOf(provider)} is not connected` : "No accounts connected"}
          hint="Connect an account to see its projects and services here." action={listing.ready ? "Connect account" : undefined} onAction={() => setForm({})} />
          : <>
            <ul className="cc-accounts" aria-label="Accounts">{inScope.map((a) => {
              const snap = snapshots[a.id];
              const state = stateOf([a], snapshots);
              return <li key={a.id}>
                <div className="cc-grow">
                  <strong>{a.label}</strong> <span className="muted">{nameOf(a.provider)}</span>
                  <p className="muted">
                    <span className={`cc-state is-${state}`}>{STATE_LABEL[state]}</span>
                    {snap?.state === "connected" && `, ${snap.resources.length} ${snap.resources.length === 1 ? "service" : "services"}`}
                    {snap?.fetched_at && `, read ${fmtWhen(snap.fetched_at)}`}
                  </p>
                  {snap?.message && <p className="cc-warn">{snap.message}{snap.fetched_at && " Showing earlier data."}</p>}
                  {snap?.warnings.map((w) => <p className="cc-warn" key={w}>{w}</p>)}
                </div>
                {a.source === "usage"
                  ? <Button onClick={() => router.replace("/infrastructure?tab=usage")}>Manage in Usage</Button>
                  : <div className="inline-actions"><Button onClick={() => setForm({ account: a })}>Edit</Button><Button onClick={() => void disconnect(a)}>Disconnect</Button></div>}
              </li>;
            })}</ul>

            <div className="toolbar">
              <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Any status</option>{(Object.keys(STATUS_LABEL) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <select aria-label="Filter by project" value={project} onChange={(e) => setProject(e.target.value)}>
                <option value="">All projects</option>{projects.map((p) => <option key={p}>{p}</option>)}
              </select>
              <p className="muted cc-count" role="status">{shown.length} of {scoped.length} services{loading && ", still loading"}</p>
            </div>

            {shown.length ? <Inventory rows={shown} />
              : loading ? <Skeleton lines={4} />
              : scoped.length ? <Empty title="Nothing matches" hint="Try a different search or filter." action="Clear filters" onAction={clear} />
              : <p className="muted">{inScope.some((a) => snapshots[a.id]?.state === "unavailable")
                ? "The inventory is unavailable. Check the messages above." : "These accounts have no projects or services."}</p>}
          </>}
      </div>
    </div>

    {form && <AccountForm providers={listing.providers} account={form.account} initial={provider || undefined} onClose={() => setForm(null)}
      onSave={async (input) => { await save(input, form.account?.id); toast(form.account ? "Account saved" : "Account connected"); }} />}
  </>;
}

function Inventory({ rows }: { rows: Row[] }) {
  return <div className="cc-scroll"><table className="cc-table">
    <thead><tr><th scope="col">Service</th><th scope="col">Project</th><th scope="col">Account</th><th scope="col">Status</th><th scope="col">Links</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={`${r.account.id}:${r.id}`}>
      <td data-label="Service"><strong>{r.name}</strong><small>{r.kind}</small></td>
      <td data-label="Project">{r.project ?? <span className="muted">None</span>}</td>
      <td data-label="Account">{r.account.label}<small>{r.providerName}</small></td>
      <td data-label="Status"><span className={`cc-status is-${r.status}`}>{STATUS_LABEL[r.status]}</span>{r.detail.toLowerCase() !== STATUS_LABEL[r.status].toLowerCase() && <small>{r.detail}</small>}</td>
      <td data-label="Links"><span className="cc-links">
        {r.url && <a href={r.url} target="_blank" rel="noreferrer">Open site</a>}
        {r.dashboardUrl && <a href={r.dashboardUrl} target="_blank" rel="noreferrer">Dashboard</a>}
        {!r.url && !r.dashboardUrl && <span className="muted">None</span>}
      </span></td>
    </tr>)}</tbody>
  </table></div>;
}
