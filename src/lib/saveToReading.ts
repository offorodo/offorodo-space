import { apiFetch } from "./api/client";
import { csrf } from "./api/real";

/** Saves a page as an article in Reading. Bookmarks are a separate list and are not touched. */
export async function saveToReading(url: string, title?: string): Promise<string> {
  const saved = await apiFetch<{ data: { id: string } }>("/api/v1/reading/save", { method: "POST", body: { url, title }, headers: await csrf(), timeoutMs: 30_000 });
  return saved.data.id;
}
