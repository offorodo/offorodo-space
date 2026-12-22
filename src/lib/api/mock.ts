import { apiFetch } from "./client";
import { ApiError, type DashboardData, type Session, type SpaceApi } from "./types";

// MOCK: sample data for UI development only. Not real metrics, not real authentication.
const previewOn = () => process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEV_PREVIEW === "1";
const day = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const ahead = (ms: number) => new Date(Date.now() + ms).toISOString();

export const mockApi: SpaceApi = {
  getStatus: (signal) => apiFetch("/api/v1/status", { signal }), // real, verified endpoint
  async getSession(): Promise<Session> {
    if (!previewOn()) throw new ApiError("unauthorized", "Sign-in is not available until the API supports it.", 401);
    return {
      session: { id: "dev", expires_at: ahead(day), created_at: ago(0) },
      user: { id: "dev", username: "Preview", role: "owner" },
      csrf_token: "preview-only",
    };
  },
  async login() {
    throw new ApiError("not_implemented", "Sign-in is not available yet: the API has no authentication endpoint.", 501);
  },
  async logout() {},
  async getDashboard(): Promise<DashboardData> {
    return {
      source: "mock",
      notes: { total: 42, updatedThisWeek: 5 },
      recentFiles: [{ id: "1", name: "Trip itinerary.pdf", sizeBytes: 482_000, updatedAt: ago(day) }, { id: "2", name: "Budget 2027.xlsx", sizeBytes: 91_000, updatedAt: ago(3 * day) }],
      bookmarks: [{ id: "1", title: "Cloudflare D1 docs", url: "https://developers.cloudflare.com/d1/" }, { id: "2", title: "Next.js docs", url: "https://nextjs.org/docs" }],
      tasksDue: [{ id: "1", title: "Review backup settings", dueAt: ahead(day) }],
      storage: { usedBytes: 1_200_000_000, quotaBytes: 5_000_000_000 },
      activity: [{ id: "1", text: "Edited note “Reading list”", at: ago(3_600_000) }, { id: "2", text: "Uploaded Trip itinerary.pdf", at: ago(day) }],
      jobs: { running: 0, queued: 1, failed: 0 },
      backup: { status: "unknown", lastSuccessAt: null },
    };
  },
};
