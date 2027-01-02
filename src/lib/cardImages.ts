/*
 * One small picture per link, kept on this device. The first view downloads and shrinks it;
 * later visits read the saved copy and make no request. Cleared on sign out.
 */
export type CardArt = { src: string; kind: "cover" | "icon" };

const STORE = "offorodo-images-v1";
const LIMIT = 800;
const RETRY_MS = 7 * 24 * 60 * 60 * 1000;
const AT_ONCE = 4;

const memory = new Map<string, CardArt | null>();
const pending = new Map<string, Promise<CardArt | null>>();
const waiting: (() => void)[] = [];
let running = 0;
let generation = 0;

export function imageKey(url: string, image?: string | null, icon = false) {
  const query = new URLSearchParams({ url });
  if (image) query.set("image", image);
  if (icon) query.set("icon", "1");
  return `/link-preview/image?${query}`;
}

/** Already loaded in this visit: shown at once, without a flash of the fallback. */
export const peekImage = (key: string) => memory.get(key);

async function turn<T>(work: () => Promise<T>) {
  if (running >= AT_ONCE) await new Promise<void>((resume) => waiting.push(resume));
  else running++;
  try { return await work(); }
  finally {
    const next = waiting.shift();
    if (next) next(); else running--;
  }
}

/** Shrinks to the size a card needs. Keeps the original if the browser cannot redraw it. */
async function shrink(blob: Blob, max: number) {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.82));
    return small && (scale < 1 || small.size < blob.size) ? small : blob;
  } catch { return blob; }
}

const art = (blob: Blob, kind: string | null): CardArt | null =>
  kind === "cover" || kind === "icon" ? { src: URL.createObjectURL(blob), kind } : null;

async function read(key: string): Promise<CardArt | null> {
  const started = generation;
  // Storage can be blocked; pictures then last only for this visit.
  const store = await caches.open(STORE).catch(() => null);
  const saved = await store?.match(key).catch(() => undefined);
  if (saved) {
    const kind = saved.headers.get("x-image-kind");
    if (kind !== "none") {
      const found = art(await saved.blob(), kind);
      memory.set(key, found);
      return found;
    }
    if (Date.now() - Number(saved.headers.get("x-saved-at")) < RETRY_MS) { memory.set(key, null); return null; }
  }
  return turn(async () => {
    const res = await fetch(key);
    // Offline, signed out or a site that is down: try again another time.
    if (!res.ok && res.status !== 404) return null;
    const kind = res.ok ? res.headers.get("x-image-kind") ?? "none" : "none";
    const blob = kind === "none" ? new Blob() : await shrink(await res.blob(), kind === "icon" ? 128 : 560);
    if (started !== generation) return null;
    try {
      await store?.put(key, new Response(blob, { headers: { "content-type": blob.type || "application/octet-stream", "x-image-kind": kind, "x-saved-at": String(Date.now()) } }));
      const keys = (await store?.keys()) ?? [];
      for (const old of keys.slice(0, Math.max(0, keys.length - LIMIT))) await store?.delete(old);
    } catch { /* storage full: still show it now */ }
    const found = art(blob, kind);
    memory.set(key, found);
    return found;
  });
}

export function loadImage(key: string) {
  if (memory.has(key)) return Promise.resolve(memory.get(key)!);
  let found = pending.get(key);
  if (!found) {
    found = read(key).catch(() => null).finally(() => pending.delete(key));
    pending.set(key, found);
  }
  return found;
}

export async function clearCardImages() {
  generation++;
  for (const item of memory.values()) if (item) URL.revokeObjectURL(item.src);
  memory.clear();
  try { await caches.delete(STORE); } catch { /* storage blocked */ }
}
