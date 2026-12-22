import { apiFetch } from "./client";
import type { DashboardData, Session, SpaceApi } from "./types";

type Envelope<T> = { data: T };
let csrfToken = "";

export const realApi: SpaceApi = {
  async getStatus(signal) {
    return apiFetch("/api/v1/status", { signal });
  },
  async getSession(signal) {
    const result = await apiFetch<Envelope<Session>>("/api/v1/auth/session", { signal });
    csrfToken = result.data.csrf_token;
    return result.data;
  },
  async login(username, password, signal) {
    const result = await apiFetch<Envelope<Session>>("/api/v1/auth/login", {
      method: "POST", body: { username, password }, signal,
    });
    csrfToken = result.data.csrf_token;
    return result.data;
  },
  async logout(signal) {
    if (!csrfToken) await this.getSession(signal);
    await apiFetch("/api/v1/auth/logout", { method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: {}, signal });
    csrfToken = "";
  },
  async getDashboard(signal): Promise<DashboardData> {
    const vaultResponse = await apiFetch<Envelope<{ id: string; name: string }[]>>("/api/v1/vaults", { signal });
    const groups = await Promise.all(vaultResponse.data.map(async (vault) => {
      const result = await apiFetch<Envelope<{ id: string; path: string; content: string; updated_at: string }[]>>(
        `/api/v1/vaults/${encodeURIComponent(vault.id)}/notes`, { signal },
      );
      return result.data.map((n) => ({ ...n, name: n.path.slice(1) }));
    }));
    const notes = groups.flat();
    const weekAgo = Date.now() - 7 * 86400_000;
    return {
      source: "api",
      notes: { total: notes.length, updatedThisWeek: notes.filter((n) => Date.parse(n.updated_at) >= weekAgo).length },
      recentFiles: notes.slice(0, 5).map((n) => ({ id: n.id, name: n.name, sizeBytes: new TextEncoder().encode(n.content).length, updatedAt: n.updated_at })),
      bookmarks: [], tasksDue: [], storage: null, activity: [], jobs: null,
      backup: { status: "unknown", lastSuccessAt: null },
    };
  },
  async getVaults(signal) {
    const result = await apiFetch<Envelope<{ id: string; name: string }[]>>("/api/v1/vaults", { signal });
    return result.data;
  },
  async createVault(name, signal) {
    const result = await apiFetch<Envelope<{ id: string; name: string }>>("/api/v1/vaults", {
      method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: { name }, signal,
    });
    return result.data;
  },
  async getNotes(vaultId, signal) {
    const result = await apiFetch<Envelope<{ id: string; path: string; content: string; updated_at: string }[]>>(
      `/api/v1/vaults/${encodeURIComponent(vaultId)}/notes`, { signal },
    );
    return result.data.map((n) => ({ ...n, name: n.path.slice(1) }));
  },
  async createNote(vaultId, title, content, signal) {
    const result = await apiFetch<Envelope<{ id: string; name: string; content: string }>>(
      `/api/v1/vaults/${encodeURIComponent(vaultId)}/notes`,
      { method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: { path: `/${title.toLowerCase().endsWith(".md") ? title : `${title}.md`}`, content }, signal },
    );
    return result.data;
  },
};
