/** Articles and reading places kept on the owner's device, so Reading works offline. */
import { apiFetch } from "@/lib/api/client";
import { csrf } from "@/lib/api/real";
import { offlineStore } from "./store";

export type Progress = { progress: number; position: number };
const PENDING = "reading:pending";
const get = async <T,>(path: string) => (await apiFetch<{ data: T }>(`/api/v1/reading/${path}`)).data;

export const readArticle = <S,>(id: string) => offlineStore.getPreference<{ state: S; html: string }>(`article:${id}`).catch(() => undefined);
export const keepArticle = (id: string, state: unknown, html: string) => offlineStore.setPreference(`article:${id}`, { state, html }).catch(() => {});
export function clearArticles() {
  try { localStorage.removeItem(PENDING); } catch { /* storage blocked */ }
  return offlineStore.removePreferences("article:").catch(() => {});
}

export function pendingProgress(): Record<string, Progress> {
  try { return JSON.parse(localStorage.getItem(PENDING) ?? "{}"); } catch { return {}; }
}
const write = (all: Record<string, Progress>) => { try { localStorage.setItem(PENDING, JSON.stringify(all)); } catch { /* storage blocked */ } };

/** Remembers the place on this device first, then tries the server. */
export async function saveProgress(id: string, value: Progress, keepalive = false) {
  write({ ...pendingProgress(), [id]: value });
  const kept = await readArticle<{ progress: object | null }>(id);
  if (kept) await keepArticle(id, { ...kept.state, progress: { finished_at: null, ...kept.state.progress, ...value } }, kept.html);
  await sendProgress(id, value, keepalive);
}
async function sendProgress(id: string, value: Progress, keepalive = false) {
  try {
    const url = `/api/v1/reading/bookmarks/${encodeURIComponent(id)}/progress`, headers = await csrf();
    // keepalive survives the app closing.
    if (keepalive) {
      const reply = await fetch(url, { method: "PATCH", keepalive, credentials: "include", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(value) });
      if (!reply.ok && reply.status !== 404) return;
    } else await apiFetch(url, { method: "PATCH", body: value, headers });
  } catch (error) {
    if ((error as { status?: number }).status !== 404) return; // Try again later.
  }
  const all = pendingProgress();
  if (all[id]?.progress === value.progress && all[id]?.position === value.position) { delete all[id]; write(all); }
}

let running = false;
/** Sends places saved offline, then downloads unarchived articles not yet on this device. */
export async function downloadArticles() {
  if (running || !navigator.onLine) return;
  running = true;
  try {
    for (const [id, value] of Object.entries(pendingProgress())) await sendProgress(id, value);
    const items = await get<{ id: string; article_status: string | null; archived_at: string | null }[]>("library");
    const paths: string[] = [];
    for (const item of items.filter((i) => i.article_status === "ready" && !i.archived_at).slice(0, 150)) {
      try {
        const base = `bookmarks/${encodeURIComponent(item.id)}`;
        if (!(await readArticle(item.id))) await keepArticle(item.id, await get(base), (await get<{ content: string }>(`${base}/content`)).content);
        paths.push(`/read/${item.id}`);
      } catch { /* this one next time */ }
    }
    (await navigator.serviceWorker?.ready)?.active?.postMessage({ type: "warm", paths });
  } catch { /* offline: next time */ } finally { running = false; }
}
