"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { fmtWhen } from "@/lib/format";
import { GROUPS, SORTS, STATE_LABEL, STATUS_LABEL, SYNC_LABEL, filterRows, isOld, paginate, rowsOf, sortRows, stateOf, type Account, type Group, type Sort, type Status } from "@/lib/infra/inventory";
import { Monitor } from "./Monitor";
import { toast } from "../toast";
import { Button, Empty, Notice, Skeleton } from "../ui";
import { AccountForm } from "./AccountForm";
import { AuditLog, Progress } from "./Operations";
import { SecurityLog } from "./SecurityLog";
import { Compare, ServiceCards, Summary } from "./Visuals";
import { useInventory } from "./useInventory";
import { useOperations } from "./useOperations";

export function ControlCenter() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab");
  const usage = tab === "usage", compare = tab === "compare", activity = tab === "activity";
  return <section className="cc-apple">
    <h1>Control Center</h1>
    <div className="segments cc-tabs" role="group" aria-label="View">
      <button type="button" aria-pressed={!usage && !activity && !compare} onClick={() => router.replace("/infrastructure")}>Overview</button>
      <button type="button" aria-pressed={compare} onClick={() => router.replace("/infrastructure?tab=compare")}>Compare</button>
      <button type="button" aria-pressed={usage} onClick={() => router.replace("/infrastructure?tab=usage")}>Monitoring</button>
      <button type="button" aria-pressed={activity} onClick={() => router.replace("/infrastructure?tab=activity")}>Operations log</button>
    </div>
    {usage ? <Monitor /> : activity ? <Activity /> : compare ? <Comparison /> : <Overview />}
  </section>;
}

function Comparison() {
  const { listing, snapshots, error, readMetrics } = useInventory();
  if (error) return <Notice>{error}</Notice>;
  if (!listing) return <Skeleton lines={4} />;
  return <Compare rows={rowsOf(listing, snapshots)} readMetrics={readMetrics} />;
}

function Activity() {
  return <><AuditLog {...useOperations()} /><SecurityLog /></>;
}

function Overview() {
  const params = useSearchParams();
  const router = useRouter();
  const { listing, snapshots, error, syncing, refresh, rescan, readMetrics, reload, save, remove } = useInventory();
  const { operations, start, error: logError } = useOperations(reload);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [project, setProject] = useState("");
  const [kind, setKind] = useState("");
  const [environment, setEnvironment] = useState("");
  const [sync, setSync] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [group, setGroup] = useState<Group>("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ account?: Account } | null>(null);
  const provider = params.get("provider") ?? "";
  const account = params.get("account") ?? "";

  if (error) return <><Notice>{error}</Notice><Button onClick={() => void refresh()}>Try again</Button></>;
  if (!listing) return <div aria-busy="true"><p className="muted">Loading accounts</p><Skeleton lines={5} /></div>;

  const go = (query: string) => { setProject(""); setKind(""); setEnvironment(""); setPage(1); router.replace(`/infrastructure${query}`, { scroll: false }); };
  const clear = () => { setQ(""); setStatus(""); setSync(""); go(""); };
  const inScope = listing.accounts.filter((a) => (!provider || a.provider === provider) && (!account || a.id === account));
  const all = rowsOf(listing, snapshots);
  const scoped = filterRows(all, { q: "", status: "", project: "", provider, account });
  const shown = sortRows(filterRows(all, { q, status, project, kind, environment, sync, provider, account }), sort, group);
  const view = paginate(shown, page);
  const values = (key: "project" | "kind" | "environment") => [...new Set(scoped.flatMap((r) => r[key] ?? []))].sort();
  const loading = inScope.some((a) => !snapshots[a.id]);
  const problems = inScope.flatMap((a) => {
    const snap = snapshots[a.id];
    return [snap?.message, ...(snap?.warnings ?? [])].flatMap((m) => m ? [{ key: `${a.id}:${m}`, account: a.label, message: m }] : []);
  });
  const filter = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => { set(e.target.value); setPage(1); };
  const nameOf = (id: string) => listing.providers.find((p) => p.id === id)?.name ?? id;

  async function disconnect(a: Account) {
    if (!window.confirm(`Disconnect ${a.label}? Its saved keys are deleted. Nothing changes at ${nameOf(a.provider)}.`)) return;
    try { await remove(a.id); go(""); toast("Account disconnected"); }
    catch (e) { toast((e as Error).message); }
  }

  return <>
    <div className="toolbar">
      <input className="input find" type="search" aria-label="Search all infrastructure" placeholder="Search every account, project and service" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      <Button onClick={() => void refresh()} disabled={syncing}>{syncing ? "Syncing…" : "Refresh"}</Button>
      <Button onClick={() => void rescan()} disabled={syncing}>Full rescan</Button>
      <Button primary disabled={!listing.ready} onClick={() => setForm({})}>Connect account</Button>
    </div>
    {!listing.ready && <Notice>Set SECRETS_KEY on the API Worker to connect accounts.</Notice>}

    {logError && <Notice>{logError}</Notice>}
    <Progress operations={operations} />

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
            <Summary rows={scoped} />
            <ul className="cc-accounts" aria-label="Accounts">{inScope.map((a) => {
              const snap = snapshots[a.id];
              const state = stateOf([a], snapshots);
              return <li key={a.id}>
                <div className="cc-grow">
                  <strong>{a.label}</strong> <span className="muted">{nameOf(a.provider)}</span>
                  <p className="muted">
                    <span className={`cc-state is-${state}`}>{STATE_LABEL[state]}</span>
                    {snap?.state === "connected" && `, ${snap.resources.length} ${snap.resources.length === 1 ? "resource" : "resources"}`}
                    {snap?.fetched_at && `, read ${fmtWhen(snap.fetched_at)}`}
                  </p>
                  {snap?.message && <p className="cc-warn">{snap.message}{snap.fetched_at && " Showing earlier data."}</p>}
                  {snap && isOld(snap.fetched_at) && <p className="cc-warn">This data is out of date.</p>}
                </div>
                {a.source === "usage"
                  ? <Button onClick={() => router.replace("/infrastructure?tab=usage")}>Manage in Monitoring</Button>
                  : <div className="inline-actions"><Button onClick={() => setForm({ account: a })}>Edit</Button><Button onClick={() => void disconnect(a)}>Disconnect</Button></div>}
              </li>;
            })}</ul>

            {!!problems.length && <details className="cc-problems">
              <summary>Sync and permission problems ({problems.length})</summary>
              <ul>{problems.map((p) => <li key={p.key}><strong>{p.account}:</strong> {p.message}</li>)}</ul>
            </details>}

            <details className="cc-filters"><summary>Filters</summary>
            <div className="toolbar">
              <select aria-label="Filter by status" value={status} onChange={filter(setStatus)}>
                <option value="">Any status</option>{(Object.keys(STATUS_LABEL) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <select aria-label="Filter by project" value={project} onChange={filter(setProject)}>
                <option value="">All projects</option>{values("project").map((v) => <option key={v}>{v}</option>)}
              </select>
              <select aria-label="Filter by resource type" value={kind} onChange={filter(setKind)}>
                <option value="">All types</option>{values("kind").map((v) => <option key={v}>{v}</option>)}
              </select>
              <select aria-label="Filter by environment" value={environment} onChange={filter(setEnvironment)}>
                <option value="">All environments</option>{values("environment").map((v) => <option key={v}>{v}</option>)}
              </select>
              <select aria-label="Filter by sync state" value={sync} onChange={filter(setSync)}>
                <option value="">Any sync state</option>{Object.entries(SYNC_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
              <select aria-label="Sort by" value={sort} onChange={filter((v) => setSort(v as Sort))}>
                {Object.entries(SORTS).map(([v, label]) => <option key={v} value={v}>Sort: {label.toLowerCase()}</option>)}
              </select>
              <select aria-label="Group by" value={group} onChange={filter((v) => setGroup(v as Group))}>
                {Object.entries(GROUPS).map(([v, label]) => <option key={v} value={v}>{v ? `Group: ${label.toLowerCase()}` : label}</option>)}
              </select>
              <p className="muted cc-count" role="status">{shown.length} of {scoped.length} resources{loading && ", still loading"}</p>
            </div>
            </details>

            {shown.length ? <ServiceCards rows={view.items} readMetrics={readMetrics} operations={operations} start={start} />
              : loading ? <Skeleton lines={4} />
              : scoped.length ? <Empty title="Nothing matches" hint="Try a different search or filter." action="Clear filters" onAction={clear} />
              : <p className="muted">{inScope.some((a) => snapshots[a.id]?.state === "unavailable")
                ? "The inventory is unavailable. Check the messages above." : "These accounts have no resources."}</p>}

            {view.pages > 1 && <nav className="toolbar" aria-label="Pages">
              <Button disabled={view.page === 1} onClick={() => setPage(view.page - 1)}>Previous</Button>
              <span className="muted">Page {view.page} of {view.pages}</span>
              <Button disabled={view.page === view.pages} onClick={() => setPage(view.page + 1)}>Next</Button>
            </nav>}
          </>}
      </div>
    </div>

    {form && <AccountForm providers={listing.providers} account={form.account} initial={provider || undefined} onClose={() => setForm(null)}
      onSave={async (input) => { await save(input, form.account?.id); toast(form.account ? "Account saved" : "Account connected"); }} />}
  </>;
}
