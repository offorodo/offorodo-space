/** Saves every section's data on the owner's device, so it can be read offline without a first visit. */
import { writeCache } from "@/lib/cache";
import { getApi } from "@/lib/api";
import { apiFetch } from "@/lib/api/client";
import { offlineStore } from "./store";
import { refreshVaultCache } from "./sync";

const data = async <T,>(path: string) => (await apiFetch<{ data: T }>(`/api/v1/${path}`)).data;

let running = false;
export async function warmData() {
  if (running || !navigator.onLine) return;
  running = true;
  const api = getApi();
  // The keys match what each page reads. One failure never stops the rest.
  const keep = async (keys: string[], load: () => Promise<unknown>) => {
    try { const value = await load(); keys.forEach((key) => writeCache(key, value)); } catch { /* next time */ }
  };
  try {
    await Promise.all([
      keep(["overview"], () => api.getOverview()),
      keep(["activity"], () => api.getActivity()),
      keep(["projects", "home:projects"], () => api.getProjects()),
      keep(["bookmarks", "home:bookmarks"], () => api.getBookmarks()),
      keep(["reading:items"], () => data("reading/library")),
      keep(["home:reading"], async () => (await data<{ archived_at: string | null }[]>("reading/library")).filter((i) => !i.archived_at)),
      keep(["reading:marks"], () => data("reading/marks")),
      keep(["reading:folders"], () => data("reading/folders")),
      keep(["files"], () => data("library")),
      keep(["trash"], () => api.getTrash()),
      (async () => {
        try {
          const groups = await api.getCollections();
          writeCache("collections", groups);
          for (const group of groups) await keep([`collection:${group.id}`], () => api.getCollection(group.id));
        } catch { /* next time */ }
      })(),
      (async () => {
        try {
          const vaults = await api.getVaults();
          await offlineStore.putVaults(vaults);
          const notes = [];
          for (const vault of vaults) notes.push(...(await refreshVaultCache(vault.id)).notes);
          writeCache("home:notes", notes.map(({ id, name, content, updated_at }) => ({ id, name, content: content.slice(0, 400), updated_at })));
        } catch { /* next time */ }
      })(),
    ]);
  } finally { running = false; }
}
