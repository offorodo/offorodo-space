"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { fmtWhen } from "@/lib/format";
import { GROUPS, SORTS, STATE_LABEL, STATUS_LABEL, SYNC_LABEL, filterRows, groupName, isOld, paginate, rowsOf, sortRows, stateOf, type Account, type Group, type Sort, type Status } from "@/lib/infra/inventory";
import { Monitor } from "./Monitor";
import { IconButton } from "../icons";
import { Card } from "../library";
import { toast } from "../toast";
import { Button, Empty, Notice, Skeleton } from "../ui";
import { AccountForm } from "./AccountForm";
import { AuditLog, Progress } from "./Operations";
import { SecurityLog } from "./SecurityLog";
import { Compare, ServiceCards } from "./Visuals";
import { useInventory } from "./useInventory";
import { useOperations } from "./useOperations";

const TABS = [["", "Services"], ["accounts", "Accounts"], ["compare", "Compare"], ["usage", "Monitoring"], ["activity", "Operations log"]] as const;

export function ControlCenter() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "";
  return <section className="cc">
    <header className="cc-head">
      <h1>Control Center</h1>
      <div className="segments tabs" role="group" aria-label="View">
        {TABS.map(([id, label]) => <button type="button" key={id} aria-pressed={tab === id}
          onClick={() => router.replace(id ? `/infrastructure?tab=${id}` : "/infrastructure")}>{label}</button>)}
      </div>
    </header>
    {tab === "usage" ? <Monitor /> : tab === "activity" ? <Activity /> : tab === "compare" ? <Comparison /> : <Overview accountsView={tab === "accounts"} />}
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

function Overview({ accountsView }: { accountsView: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const { listing, snapshots, error, syncing, refresh, rescan, readMetrics, reload, save, remove } = useInventory();
  const { operations, start, error: logError } = useOperations(reload);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [project, setProject] = useState("");
  const [kind, setKind] = useState("");
  const [environment, setEnvironment] = useState("");
  const [sync_, setSync] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [group, setGroup] = useState<Group>("provider");
  const [panel, setPanel] = useState<"" | "filters" | "warnings">("");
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
  const shown = sortRows(filterRows(all, { q, status, project, kind, environment, sync: sync_, provider, account }), sort, group);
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

  const form_ = form && <AccountForm providers={listing.providers} account={form.account} initial={provider || undefined} onClose={() => setForm(null)}
    onSave={async (input) => { await save(input, form.account?.id); toast(form.account ? "Account saved" : "Account connected"); }} />;
  const connect = <Button primary disabled={!listing.ready} onClick={() => setForm({})}>Connect account</Button>;
  const sync = <Button onClick={() => void refresh()} disabled={syncing}>{syncing ? "Syncing…" : "Refresh"}</Button>;
  const notices = <>
    {!listing.ready && <Notice>Set SECRETS_KEY on the API Worker to connect accounts.</Notice>}
    {logError && <Notice>{logError}</Notice>}
    <Progress operations={operations} />
  </>;

  if (accountsView) return <>
    <div className="cc-bar">{connect}{sync}<Button onClick={() => void rescan()} disabled={syncing}>Full rescan</Button></div>
    {notices}
    {listing.accounts.map((a) => snapshots[a.id]?.message && <p key={a.id} className="cc-warn">{a.label}: {snapshots[a.id]!.message}</p>)}
    {!listing.accounts.length && <Empty title="No accounts connected" hint="Connect an account to see its projects and services here." />}
    {listing.providers.map((p) => {
      const owned = listing.accounts.filter((a) => a.provider === p.id);
      if (!owned.length) return null;
      return <section key={p.id} className="cc-section">
        <h2>{p.name}<span>{owned.length}</span></h2>
        <ul className="tiles">{owned.map((a) => {
          const snap = snapshots[a.id];
          const state = stateOf([a], snapshots);
          const stale = snap && isOld(snap.fetched_at);
          return <Card key={a.id} title={a.label} onOpen={() => router.replace(`/infrastructure?account=${a.id}`)}
            sub={<><span className={`cc-pill is-${state}`}>{STATE_LABEL[state]}</span>
              {snap?.state === "connected" && ` · ${snap.resources.length} ${snap.resources.length === 1 ? "service" : "services"}`}
              {snap?.message ? " · needs attention" : stale ? " · out of date" : snap?.fetched_at && ` · ${fmtWhen(snap.fetched_at)}`}</>}>
            <IconButton icon="preview" label="View services" onClick={() => router.replace(`/infrastructure?account=${a.id}`)} />
            {a.source === "usage"
              ? <IconButton icon="edit" label="Manage in Monitoring" onClick={() => router.replace("/infrastructure?tab=usage")} />
              : <><IconButton icon="edit" label="Edit account" onClick={() => setForm({ account: a })} />
                <IconButton icon="trash" label="Disconnect" onClick={() => void disconnect(a)} /></>}
          </Card>;
        })}</ul>
      </section>;
    })}
    {form_}
  </>;

  const tiles: [string, string, number][] = [["", "Services", scoped.length],
    ...(["live", "deploying", "failed", "suspended"] as Status[]).map((s): [string, string, number] => [s, STATUS_LABEL[s], scoped.filter((r) => r.status === s).length])];
  const connected = listing.providers.filter((p) => listing.accounts.some((a) => a.provider === p.id));
  const sections = new Map<string, typeof view.items>();
  for (const r of view.items) { const name = groupName(r, group); sections.set(name, [...(sections.get(name) ?? []), r]); }
  const scopedAccount = listing.accounts.find((a) => a.id === account);

  return <>
    {notices}
    {!inScope.length ? <Empty title={provider ? `${nameOf(provider)} is not connected` : "No accounts connected"}
      hint="Connect an account to see its projects and services here." action={listing.ready ? "Connect account" : undefined} onAction={() => setForm({})} />
      : <>
        <div className="cc-metrics" role="group" aria-label="Filter by status">{tiles.map(([id, label, count]) =>
          <button type="button" key={label} className={`cc-metric ${id ? `is-${id}` : ""}`} aria-pressed={status === id} onClick={() => { setStatus(status === id ? "" : id); setPage(1); }}>
            <span>{label}</span><strong>{loading && !scoped.length ? "–" : count}</strong>
          </button>)}
        </div>

        <div className="cc-bar">
          <input className="input find" type="search" aria-label="Search services" placeholder="Search services" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          {connected.length > 1 && <select aria-label="Provider" value={provider} onChange={(e) => go(e.target.value ? `?provider=${e.target.value}` : "")}>
            <option value="">All providers</option>{connected.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>}
          {!!problems.length && <IconButton className="cc-tool is-warning" icon="alert" label={`${problems.length} sync ${problems.length === 1 ? "warning" : "warnings"}`} aria-expanded={panel === "warnings"} onClick={() => setPanel(panel === "warnings" ? "" : "warnings")} />}
          <IconButton className="cc-tool" icon="filter" label="Filters and sorting" aria-expanded={panel === "filters"} onClick={() => setPanel(panel === "filters" ? "" : "filters")} />
          <IconButton className="cc-tool" icon="refresh" label={syncing ? "Syncing…" : "Refresh"} disabled={syncing} onClick={() => void refresh()} />
          <IconButton className="cc-tool is-main" icon="plus" label="Connect account" disabled={!listing.ready} onClick={() => setForm({})} />
        </div>
        {scopedAccount && <p className="cc-scope">Showing {scopedAccount.label}<Button onClick={() => go("")}>Show all</Button></p>}

        {panel === "warnings" && !!problems.length && <ul className="cc-panel">{problems.map((p) => <li key={p.key}><strong>{p.account}:</strong> {p.message}</li>)}</ul>}

        {panel === "filters" && <div className="cc-panel">
          <div className="toolbar">
            <select aria-label="Filter by project" value={project} onChange={filter(setProject)}>
              <option value="">All projects</option>{values("project").map((v) => <option key={v}>{v}</option>)}
            </select>
            <select aria-label="Filter by resource type" value={kind} onChange={filter(setKind)}>
              <option value="">All types</option>{values("kind").map((v) => <option key={v}>{v}</option>)}
            </select>
            <select aria-label="Filter by environment" value={environment} onChange={filter(setEnvironment)}>
              <option value="">All environments</option>{values("environment").map((v) => <option key={v}>{v}</option>)}
            </select>
            <select aria-label="Filter by sync state" value={sync_} onChange={filter(setSync)}>
              <option value="">Any sync state</option>{Object.entries(SYNC_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
            <select aria-label="Sort by" value={sort} onChange={filter((v) => setSort(v as Sort))}>
              {Object.entries(SORTS).map(([v, label]) => <option key={v} value={v}>Sort: {label.toLowerCase()}</option>)}
            </select>
            <select aria-label="Group by" value={group} onChange={filter((v) => setGroup(v as Group))}>
              {Object.entries(GROUPS).map(([v, label]) => <option key={v} value={v}>{v ? `Group: ${label.toLowerCase()}` : label}</option>)}
            </select>
            <Button onClick={() => void rescan()} disabled={syncing}>Full rescan</Button>
          </div>
        </div>}

        {shown.length ? [...sections].map(([name, rows]) => <section key={name} className="cc-section">
            {name && <h2>{name}<span>{rows.length}</span></h2>}
            <ServiceCards rows={rows} readMetrics={readMetrics} operations={operations} start={start} />
          </section>)
          : loading ? <Skeleton lines={4} />
          : scoped.length ? <Empty title="Nothing matches" hint="Try a different search or filter." action="Clear filters" onAction={clear} />
          : <p className="muted">{inScope.some((a) => snapshots[a.id]?.state === "unavailable")
            ? "The inventory is unavailable. Check the warnings above." : "These accounts have no services."}</p>}

        {view.pages > 1 && <nav className="toolbar" aria-label="Pages">
          <Button disabled={view.page === 1} onClick={() => setPage(view.page - 1)}>Previous</Button>
          <span className="muted">Page {view.page} of {view.pages}</span>
          <Button disabled={view.page === view.pages} onClick={() => setPage(view.page + 1)}>Next</Button>
        </nav>}
      </>}
    {form_}
  </>;
}
