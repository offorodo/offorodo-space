export type DataSource = "api" | "mock";
export type ApiErrorKind = "unauthorized" | "server" | "network" | "client" | "not_implemented";

export class ApiError extends Error {
  constructor(public kind: ApiErrorKind, message: string, public status = 0) {
    super(message);
    this.name = "ApiError";
  }
}

/** Verified against offorodo-space-api: GET /api/v1/status */
export interface ApiStatus { ok: boolean; api: string; database: "connected" | "unavailable" }

/** PROPOSED (not implemented by the API yet). See docs/api-contract.md */
export interface Session { user: { id: string; displayName: string }; expiresAt: string }
export interface DashboardData {
  source: DataSource;
  notes: { total: number; updatedThisWeek: number };
  recentFiles: { id: string; name: string; sizeBytes: number; updatedAt: string }[];
  bookmarks: { id: string; title: string; url: string }[];
  tasksDue: { id: string; title: string; dueAt: string }[];
  storage: { usedBytes: number; quotaBytes: number } | null;
  activity: { id: string; text: string; at: string }[];
  jobs: { running: number; queued: number; failed: number } | null;
  backup: { status: "ok" | "stale" | "unknown"; lastSuccessAt: string | null };
}
export interface SpaceApi {
  getStatus(signal?: AbortSignal): Promise<ApiStatus>;
  getSession(signal?: AbortSignal): Promise<Session>;
  login(username: string, password: string, signal?: AbortSignal): Promise<Session>;
  logout(signal?: AbortSignal): Promise<void>;
  getDashboard(signal?: AbortSignal): Promise<DashboardData>;
}
