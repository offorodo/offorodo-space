export type Status = "live" | "deploying" | "failed" | "suspended" | "unknown";
export type Resource = {
  id: string; project: string | null; name: string; kind: string;
  status: Status; detail: string; url: string | null; dashboardUrl: string | null; updatedAt: string | null;
  group?: string; workspace?: string | null; environment?: string | null; region?: string | null; plan?: string | null;
  domains?: string[]; repo?: string | null; branch?: string | null; source?: string | null;
  createdAt?: string | null; deployedAt?: string | null; deployments?: { id: string; status: string; at: string | null }[]; sizeBytes?: number | null;
  metricsSupported?: boolean; cpu?: number | null; cpuLimit?: number | null; memory?: number | null; memoryLimit?: number | null;
  metricsAt?: string | null; metricsNote?: string | null; sync?: "current" | "stale" | "missing"; lastSeenAt?: string;
};
export type Field = { name: string; label: string; secret: boolean; required: boolean };
export type Provider = { id: string; name: string; help: string; fields: Field[] };
export type Account = { id: string; provider: string; label: string; source: "control_center" | "usage"; updated_at: string | null };
export type Listing = { ready: boolean; providers: Provider[]; accounts: Account[] };
export type Snapshot = { state: "connected" | "unavailable"; fetched_at: string | null; message: string | null; resources: Resource[]; warnings: string[] };
/** undefined while loading */
export type Snapshots = Record<string, Snapshot | undefined>;
export type ConnectionState = "disconnected" | "loading" | "unavailable" | "connected";

export const STATUS_LABEL: Record<Status, string> = { live: "Live", deploying: "Deploying", failed: "Failed", suspended: "Suspended", unknown: "Unknown" };
export const STATE_LABEL: Record<ConnectionState, string> = { disconnected: "Not connected", loading: "Loading", unavailable: "Unavailable", connected: "Connected" };

/** The least healthy account decides how a group reads. */
export function stateOf(accounts: Account[], snapshots: Snapshots): ConnectionState {
  if (!accounts.length) return "disconnected";
  if (accounts.some((a) => !snapshots[a.id])) return "loading";
  return accounts.some((a) => snapshots[a.id]!.state === "unavailable") ? "unavailable" : "connected";
}

export type Row = Resource & { account: Account; providerName: string };
export function rowsOf({ accounts, providers }: Listing, snapshots: Snapshots): Row[] {
  return accounts.flatMap((account) => (snapshots[account.id]?.resources ?? []).map((r) =>
    ({ ...r, account, providerName: providers.find((p) => p.id === account.provider)?.name ?? account.provider })));
}

export const SYNC_LABEL = { current: "Current", stale: "Stale", missing: "Not returned" } as const;
export const SYNC_EVERY = 5 * 60_000;
/** Two missed syncs. */
export const isOld = (fetchedAt: string | null, now = Date.now()) => !!fetchedAt && now - Date.parse(fetchedAt) > 2 * SYNC_EVERY;

export const rowKey = (r: Row) => `${r.account.id}:${r.id}`;
export const accountName = (r: Row) => r.workspace && r.workspace !== r.account.label ? `${r.account.label} (${r.workspace})` : r.account.label;

export type Filters = { q: string; provider: string; account: string; project: string; status: string; kind?: string; environment?: string; sync?: string };
/** Every word of the search has to appear somewhere in the row. */
export function filterRows(rows: Row[], f: Filters): Row[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if ((f.provider && r.account.provider !== f.provider) || (f.account && r.account.id !== f.account)) return false;
    if ((f.project && r.project !== f.project) || (f.status && r.status !== f.status)) return false;
    if ((f.kind && r.kind !== f.kind) || (f.environment && r.environment !== f.environment) || (f.sync && (r.sync ?? "current") !== f.sync)) return false;
    const text = [r.providerName, accountName(r), r.project, r.name, r.kind, r.environment, r.detail, STATUS_LABEL[r.status], r.url, r.repo, r.branch, r.id, ...(r.domains ?? [])].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export const SORTS = { name: "Name", deployed: "Last deployment", updated: "Last activity", memory: "Memory used", cpu: "CPU used" } as const;
export type Sort = keyof typeof SORTS;
export const GROUPS = { "": "No grouping", provider: "Provider", account: "Account", project: "Project" } as const;
export type Group = keyof typeof GROUPS;

const weight = (r: Row, sort: Exclude<Sort, "name">) =>
  sort === "deployed" ? Date.parse(r.deployedAt ?? "") || 0 : sort === "updated" ? Date.parse(r.updatedAt ?? "") || 0 : r[sort] ?? -1;
export const groupName = (r: Row, group: Group) =>
  group === "provider" ? r.providerName : group === "account" ? `${r.providerName}: ${accountName(r)}` : group === "project" ? r.project ?? "No project" : "";

/** Sorted so that each group is contiguous, which keeps pages in group order. */
export function sortRows(rows: Row[], sort: Sort, group: Group): Row[] {
  return [...rows].sort((a, b) => groupName(a, group).localeCompare(groupName(b, group))
    || (sort === "name" ? 0 : weight(b, sort) - weight(a, sort)) || a.name.localeCompare(b.name));
}

export const PAGE_SIZE = 50;
export function paginate<T>(items: T[], page: number) {
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE)), current = Math.min(Math.max(page, 1), pages);
  return { pages, page: current, items: items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) };
}

export const fmtBytes = (v: number) => v >= 1024 ** 3 ? `${(v / 1024 ** 3).toFixed(2)} GiB` : `${(v / 1024 ** 2).toFixed(1)} MiB`;
export const fmtCpu = (v: number) => `${Number(v.toPrecision(3))} CPU`;
export function usage(value: number | null | undefined, limit: number | null | undefined, format: (v: number) => string): string {
  if (value === null || value === undefined) return "Not available";
  return limit ? `${format(value)} of ${format(limit)} (${Math.round((value / limit) * 100)}%)` : format(value);
}
