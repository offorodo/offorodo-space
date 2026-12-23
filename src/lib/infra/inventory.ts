export type Status = "live" | "deploying" | "failed" | "suspended" | "unknown";
export type Resource = {
  id: string; project: string | null; name: string; kind: string;
  status: Status; detail: string; url: string | null; dashboardUrl: string | null; updatedAt: string | null;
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

export type Filters = { q: string; provider: string; account: string; project: string; status: string };
/** Every word of the search has to appear somewhere in the row. */
export function filterRows(rows: Row[], f: Filters): Row[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if ((f.provider && r.account.provider !== f.provider) || (f.account && r.account.id !== f.account)) return false;
    if ((f.project && r.project !== f.project) || (f.status && r.status !== f.status)) return false;
    const text = [r.providerName, r.account.label, r.project, r.name, r.kind, r.detail, STATUS_LABEL[r.status], r.url].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
