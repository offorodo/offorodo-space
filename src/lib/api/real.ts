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
      method: "POST", body: { username, password, transport: "cookie" }, signal,
    });
    csrfToken = result.data.csrf_token;
    return result.data;
  },
  async logout(signal) {
    if (!csrfToken) await this.getSession(signal);
    await apiFetch("/api/v1/auth/logout", { method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: {}, signal });
    csrfToken = "";
  },
  async getDashboard(signal) {
    const result = await apiFetch<Envelope<DashboardData>>("/api/v1/dashboard", { signal });
    return result.data;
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
    const result = await apiFetch<Envelope<{ id: string; name: string; content: string; updated_at: string }[]>>(
      `/api/v1/vaults/${encodeURIComponent(vaultId)}/notes`, { signal },
    );
    return result.data;
  },
  async createNote(vaultId, title, content, signal) {
    const result = await apiFetch<Envelope<{ id: string; name: string; content: string }>>(
      `/api/v1/vaults/${encodeURIComponent(vaultId)}/notes`,
      { method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: { title, content }, signal },
    );
    return result.data;
  },
};
