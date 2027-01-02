import { apiFetch } from "./client";
import { clearCache } from "../cache";
import type { ActiveSession, Activity, Bookmark, BookmarkInput, Overview, Project, ProjectInput, SearchHit, Session, SpaceApi, GuestPass, TrashItem, Mark } from "./types";

type Envelope<T> = { data: T };
import { applyServerMeta, type ServerMeta } from "../noteMeta";
type NoteSummary = { id: string; path: string; updated_at: string; content?: string } & ServerMeta;
type NoteDetail = { id: string; path: string; content: string; updated_at: string };
let csrfToken = "";
let isGuest = false;
// A sign-in that expired or was replaced in another tab makes the cached token useless.
if (typeof window !== "undefined") window.addEventListener("auth-lost", () => { csrfToken = ""; });

async function fetchNotes(vaultId: string, signal?: AbortSignal) {
  const list = await apiFetch<Envelope<NoteSummary[]> & { page: { limit: number; next_cursor: string | null; has_more: boolean } }>(
    `/api/v1/vaults/${encodeURIComponent(vaultId)}/notes?include=content`, { signal },
  );
  return Promise.all(list.data.map(async (item) => {
    if (!isGuest) applyServerMeta(item.id, item); // So a lock set on another device hides the note everywhere.
    if (typeof item.content === "string") return { ...item, content: item.content, name: item.path.slice(1) };
    const detail = await apiFetch<Envelope<NoteDetail>>(`/api/v1/notes/${encodeURIComponent(item.id)}`, { signal });
    return { ...detail.data, name: detail.data.path.slice(1) };
  }));
}

export async function csrf(signal?: AbortSignal) {
  if (!csrfToken) await realApi.getSession(signal);
  return { "X-CSRF-Token": csrfToken };
}

export const realApi: SpaceApi = {
  async getStatus(signal) {
    return apiFetch("/api/v1/status", { signal });
  },
  async getSession(signal) {
    const result = await apiFetch<Envelope<Session>>("/api/v1/auth/session", { signal });
    csrfToken = result.data.csrf_token;
    isGuest = result.data.user?.role === "guest";
    return result.data;
  },
  async login(username, password, signal) {
    const result = await apiFetch<Envelope<Session>>("/api/v1/auth/login", {
      method: "POST", body: { username, password }, signal,
    });
    csrfToken = result.data.csrf_token;
    isGuest = false;
    return result.data;
  },
  async logout(signal) {
    if (!csrfToken) await this.getSession(signal);
    await apiFetch("/api/v1/auth/logout", { method: "POST", headers: { "X-CSRF-Token": csrfToken }, signal });
    clearCache();
    csrfToken = "";
    isGuest = false;
  },
  async guestLogin(password) {
    const result = await apiFetch<Envelope<Session>>("/api/v1/auth/guest", { method: "POST", body: { password } });
    clearCache();
    csrfToken = result.data.csrf_token;
    isGuest = true;
    return result.data;
  },
  async getGuestPasses() {
    return (await apiFetch<Envelope<GuestPass[]>>("/api/v1/auth/guest-passes")).data;
  },
  async createGuestPass(input) {
    return (await apiFetch<Envelope<GuestPass & { password?: string }>>("/api/v1/auth/guest-passes", { method: "POST", headers: await csrf(), body: input })).data;
  },
  async cancelGuestPass(id) {
    await apiFetch<void>(`/api/v1/auth/guest-passes/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf() });
  },
  async getOverview(signal) {
    return (await apiFetch<Envelope<Overview>>("/api/v1/overview", { signal })).data;
  },
  async search(query, signal) {
    return (await apiFetch<Envelope<SearchHit[]>>(`/api/v1/search?q=${encodeURIComponent(query)}`, { signal })).data;
  },
  async getActivity(signal) {
    return (await apiFetch<Envelope<Activity[]>>("/api/v1/activity", { signal })).data;
  },
  async getTrash(signal) {
    return (await apiFetch<Envelope<TrashItem[]>>("/api/v1/trash", { signal })).data;
  },
  async clearTrash(signal) {
    const result = await apiFetch<Envelope<{ count: number; bytes: number }>>("/api/v1/trash", { method: "DELETE", headers: await csrf(signal), signal });
    return result.data;
  },
  async restore(type, id, signal) {
    await apiFetch<void>(`/api/v1/trash/${type}/${encodeURIComponent(id)}/restore`, { method: "POST", headers: await csrf(signal), signal });
  },
  async getSessions(signal) {
    return (await apiFetch<Envelope<ActiveSession[]>>("/api/v1/auth/sessions", { signal })).data;
  },
  async revokeSession(id, signal) {
    await apiFetch<void>(`/api/v1/auth/sessions/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf(signal), signal });
  },
  async changePassword(current, next, signal) {
    await apiFetch<void>("/api/v1/auth/password", { method: "POST", headers: await csrf(signal), body: { current_password: current, new_password: next }, signal });
  },
  async emailResetLink(username) {
    await apiFetch<void>("/api/v1/auth/forgot", { method: "POST", body: { username } });
  },
  async resetPassword(token, next) {
    await apiFetch<void>("/api/v1/auth/reset", { method: "POST", body: { token, new_password: next } });
  },
  async recoverPassword(username, code, next) {
    await apiFetch<void>("/api/v1/auth/recover", { method: "POST", body: { username, code, new_password: next } });
  },
  async getRecoveryStatus(signal) {
    return (await apiFetch<Envelope<{ remaining: number }>>("/api/v1/auth/recovery-codes", { signal })).data;
  },
  async createRecoveryCodes(current) {
    return (await apiFetch<Envelope<{ codes: string[] }>>("/api/v1/auth/recovery-codes", { method: "POST", headers: await csrf(), body: { current_password: current } })).data.codes;
  },
  async getHomepageConfig(signal) {
    const result = await apiFetch<Envelope<import("./types").HomepageConfig>>("/api/v1/homepage", { signal });
    return result.data;
  },
  async updateHomepageConfig(input, signal) {
    const result = await apiFetch<Envelope<import("./types").HomepageConfig>>("/api/v1/homepage", { method: "PATCH", headers: await csrf(signal), body: input, signal });
    return result.data;
  },
  async getCollections(signal) {
    const result = await apiFetch<Envelope<import("./types").Collection[]>>("/api/v1/collections", { signal });
    return result.data;
  },
  async getCollection(id, signal) {
    const result = await apiFetch<Envelope<import("./types").CollectionDetail>>(`/api/v1/collections/${encodeURIComponent(id)}`, { signal });
    return result.data;
  },
  async createCollection(input, signal) {
    const result = await apiFetch<Envelope<import("./types").Collection>>("/api/v1/collections", { method: "POST", headers: await csrf(signal), body: input, signal });
    return result.data;
  },
  async updateCollection(id, input, signal) {
    const result = await apiFetch<Envelope<import("./types").Collection>>(`/api/v1/collections/${encodeURIComponent(id)}`, { method: "PATCH", headers: await csrf(signal), body: input, signal });
    return result.data;
  },
  async deleteCollection(id, signal) {
    await apiFetch<void>(`/api/v1/collections/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf(signal), signal });
  },
  async addCollectionItem(id, item_type, item_id, signal) {
    await apiFetch<Envelope<unknown>>(`/api/v1/collections/${encodeURIComponent(id)}/items`, { method: "POST", headers: await csrf(signal), body: { item_type, item_id }, signal });
  },
  async removeCollectionItem(id, item_type, item_id, signal) {
    await apiFetch<void>(`/api/v1/collections/${encodeURIComponent(id)}/items/${encodeURIComponent(item_type)}/${encodeURIComponent(item_id)}`, { method: "DELETE", headers: await csrf(signal), signal });
  },
  async getBookmarks(signal): Promise<Bookmark[]> {
    const result = await apiFetch<Envelope<Bookmark[]>>("/api/v1/bookmarks", { signal });
    return result.data;
  },
  async createBookmark(input: BookmarkInput, signal) {
    const result = await apiFetch<Envelope<Bookmark>>("/api/v1/bookmarks", { method: "POST", headers: await csrf(signal), body: input, signal });
    return result.data;
  },
  async updateBookmark(id, input, signal) {
    const result = await apiFetch<Envelope<Bookmark>>(`/api/v1/bookmarks/${encodeURIComponent(id)}`, { method: "PATCH", headers: await csrf(signal), body: input, signal });
    return result.data;
  },
  async deleteBookmark(id, signal) {
    await apiFetch<void>(`/api/v1/bookmarks/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf(signal), signal });
  },
  async getProjects(signal): Promise<Project[]> {
    const result = await apiFetch<Envelope<Project[]>>("/api/v1/projects", { signal });
    return result.data;
  },
  async createProject(input: ProjectInput, signal) {
    const result = await apiFetch<Envelope<Project>>("/api/v1/projects", { method: "POST", headers: await csrf(signal), body: input, signal });
    return result.data;
  },
  async updateProject(id, input, signal) {
    const result = await apiFetch<Envelope<Project>>(`/api/v1/projects/${encodeURIComponent(id)}`, { method: "PATCH", headers: await csrf(signal), body: input, signal });
    return result.data;
  },
  async deleteProject(id, signal) {
    await apiFetch<void>(`/api/v1/projects/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf(signal), signal });
  },
  async getVaults(signal) {
    const result = await apiFetch<Envelope<{ id: string; name: string }[]>>("/api/v1/vaults", { signal });
    return result.data;
  },
  async getBookmarkVaults() {
    return (await apiFetch<Envelope<{ id: string; name: string }[]>>("/api/v1/bookmark-vaults")).data;
  },
  async createBookmarkVault(name) {
    return (await apiFetch<Envelope<{ id: string; name: string }>>("/api/v1/bookmark-vaults", { method: "POST", headers: await csrf(), body: { name } })).data;
  },
  async renameBookmarkVault(id, name) {
    await apiFetch<void>(`/api/v1/bookmark-vaults/${encodeURIComponent(id)}`, { method: "PATCH", headers: await csrf(), body: { name } });
  },
  async deleteBookmarkVault(id) {
    await apiFetch<void>(`/api/v1/bookmark-vaults/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf() });
  },
  async renameVault(id, name) {
    await apiFetch<void>(`/api/v1/vaults/${encodeURIComponent(id)}`, { method: "PATCH", headers: await csrf(), body: { name } });
  },
  async deleteVault(id) {
    await apiFetch<void>(`/api/v1/vaults/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf() });
  },
  async createVault(name, signal) {
    const result = await apiFetch<Envelope<{ id: string; name: string }>>("/api/v1/vaults", {
      method: "POST", headers: await csrf(signal), body: { name }, signal,
    });
    return result.data;
  },
  async getNotes(vaultId, signal) {
    return fetchNotes(vaultId, signal);
  },
  async updateNote(id, content, title, signal) {
    const path = title ? `/${title}.md` : undefined;
    const result = await apiFetch<Envelope<{ path?: string }>>(`/api/v1/notes/${encodeURIComponent(id)}`, { method: "PATCH", headers: await csrf(signal), body: { content, path }, signal });
    // An older API ignores `path`; do not report a rename that did not happen.
    if (path && result.data.path !== path) throw new Error("rename_unsupported");
  },
  async getMarks(noteId, signal) {
    return (await apiFetch<Envelope<Mark[]>>(`/api/v1/notes/${encodeURIComponent(noteId)}/marks`, { signal })).data;
  },
  async addMark(noteId, input, signal) {
    return (await apiFetch<Envelope<Mark>>(`/api/v1/notes/${encodeURIComponent(noteId)}/marks`, { method: "POST", headers: await csrf(signal), body: input, signal })).data;
  },
  async updateMark(id, note, signal) {
    await apiFetch<unknown>(`/api/v1/marks/${encodeURIComponent(id)}`, { method: "PATCH", headers: await csrf(signal), body: { note }, signal });
  },
  async deleteMark(id, signal) {
    await apiFetch<unknown>(`/api/v1/marks/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf(signal), signal });
  },
  async moveNote(id, vaultId, signal) {
    await apiFetch<void>(`/api/v1/notes/${encodeURIComponent(id)}/vault`, { method: "PATCH", headers: await csrf(signal), body: { vault_id: vaultId }, signal });
  },
  async deleteNote(id, signal) {
    await apiFetch<void>(`/api/v1/notes/${encodeURIComponent(id)}`, { method: "DELETE", headers: await csrf(signal), signal });
  },
  async createNote(vaultId, title, content, signal) {
    const result = await apiFetch<Envelope<{ id: string; path: string; content: string }>>(
      `/api/v1/vaults/${encodeURIComponent(vaultId)}/notes`,
      { method: "POST", headers: await csrf(signal), body: { path: `/${title.toLowerCase().endsWith(".md") ? title : `${title}.md`}`, content }, signal },
    );
    return result.data;
  },
};
