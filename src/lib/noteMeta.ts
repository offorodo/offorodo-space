/** Note colours and locks across devices. localStorage is the offline copy; the server is the shared one. */
import { apiFetch } from "./api/client";
import { moveLock, readLocks } from "./noteLock";
import { offlineStore } from "./offline/store";

/** null: never set on the server. "": cleared. Missing: an API that cannot store them yet. */
/** A temporary guest gets `locked` in place of the lock itself, and no text. */
export type ServerMeta = { color?: string | null; lock_salt?: string | null; lock_hash?: string | null; locked?: boolean; folder?: string | null; sort?: number | null };
type Field = "color" | "lock" | "place";
/** A note's folder ("" for none) and hand-arranged position (0 for never arranged). */
export type Place = { folder: string; sort: number };
/** Changes not yet accepted by the server, each stamped so a newer edit is not forgotten. */
type Pending = Record<string, Partial<Record<Field, string>>>;

const TINTS_KEY = "notes:tints", LOCKS_KEY = "notes:locks", PENDING_KEY = "notes:meta-pending", PLACES_KEY = "notes:places";

function read<T>(key: string): T {
  try { return JSON.parse(localStorage.getItem(key) ?? "{}") as T; } catch { return {} as T; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ }
}

export const readTints = () => read<Record<string, string>>(TINTS_KEY);
export const saveTint = (id: string, tint: string) => write(TINTS_KEY, { ...readTints(), [id]: tint });

export const readPlaces = () => read<Record<string, Place>>(PLACES_KEY);
export const savePlaces = (places: Record<string, Place>) => write(PLACES_KEY, places);

/** Forgets a note's folder and position, including a change still waiting to be sent. */
export function clearPlace(id: string) {
  const places = readPlaces();
  delete places[id];
  savePlaces(places);
  const pending = read<Pending>(PENDING_KEY);
  delete pending[id]?.place;
  if (pending[id] && !Object.keys(pending[id]!).length) delete pending[id];
  write(PENDING_KEY, pending);
}

export function markMeta(id: string, field: Field) {
  const pending = read<Pending>(PENDING_KEY);
  pending[id] = { ...pending[id], [field]: `${Date.now()}-${Math.random()}` };
  write(PENDING_KEY, pending);
}

/** A note that gets a new id takes its colour, lock and unsent changes along. */
export function moveMeta(from: string, to: string) {
  for (const key of [TINTS_KEY, PENDING_KEY, PLACES_KEY]) {
    const all = read<Record<string, unknown>>(key);
    if (!(from in all)) continue;
    all[to] = all[from];
    delete all[from];
    write(key, all);
  }
  try { moveLock(from, to); } catch { /* storage blocked */ }
}

/** Takes the server's colour and lock, except where this device has a newer change to send. */
export function applyServerMeta(id: string, meta: ServerMeta) {
  const waiting = read<Pending>(PENDING_KEY)[id];
  if (meta.color !== undefined && !waiting?.color) {
    const tints = readTints();
    // Never set on the server: send up what this device saved before syncing existed.
    if (meta.color === null) { if (tints[id]) markMeta(id, "color"); }
    else if ((tints[id] ?? "") !== meta.color) saveTint(id, meta.color);
  }
  if (meta.folder !== undefined && !waiting?.place) {
    const places = readPlaces();
    // Never set on the server: send up what was arranged here before the API could store it.
    if (meta.folder === null && (meta.sort ?? null) === null) { if (places[id]) markMeta(id, "place"); }
    else savePlaces({ ...places, [id]: { folder: meta.folder ?? "", sort: meta.sort ?? 0 } });
  }
  if (meta.lock_hash !== undefined && !waiting?.lock) {
    const locks = readLocks();
    if (meta.lock_hash === null) { if (locks[id]) markMeta(id, "lock"); }
    else if (meta.lock_hash && meta.lock_salt) write(LOCKS_KEY, { ...locks, [id]: { salt: meta.lock_salt, hash: meta.lock_hash } });
    else if (locks[id]) { delete locks[id]; write(LOCKS_KEY, locks); }
  }
}

let sending: Promise<void> = Promise.resolve();
async function send() {
  const queue = Object.entries(read<Pending>(PENDING_KEY));
  if (!queue.length) return;
  const { data } = await apiFetch<{ data: { csrf_token: string } }>("/api/v1/auth/session");
  for (const [id, fields] of queue) {
    const row = await offlineStore.getNote(id).catch(() => undefined);
    if (row && !row.server_id) continue; // Made offline: wait until the note itself is on the server.
    const url = `/api/v1/notes/${encodeURIComponent(row?.server_id ?? id)}/meta`;
    const patch = async (body: object) => {
      try { await apiFetch<void>(url, { method: "PATCH", headers: { "X-CSRF-Token": data.csrf_token }, body }); return true; }
      catch (error) { return (error as { status?: number }).status === 404; } // Otherwise keep it for the next pass.
    };
    const done: Field[] = [];
    const look = {
      ...(fields.color ? { color: readTints()[id] ?? "" } : {}),
      ...(fields.lock ? { lock: readLocks()[id] ?? null } : {}),
    };
    if ((fields.color || fields.lock) && await patch(look)) done.push("color", "lock");
    // Sent on its own: an API without folders refuses it, and it stays queued.
    const place = readPlaces()[id];
    if (fields.place && (!place || await patch(place))) done.push("place");
    const latest = read<Pending>(PENDING_KEY);
    for (const field of done) if (latest[id]?.[field] === fields[field]) delete latest[id]![field];
    if (latest[id] && !Object.keys(latest[id]!).length) delete latest[id];
    write(PENDING_KEY, latest);
  }
}
/** Sends waiting colour and lock changes, one pass at a time. Failures stay queued. */
export function flushNoteMeta() {
  sending = sending.then(send).catch(() => {});
  return sending;
}
