import { getApi } from "@/lib/api";
import { ApiError } from "@/lib/api/types";
import { applyServerMeta, clearPlace, flushNoteMeta, moveMeta } from "@/lib/noteMeta";
import { offlineStore, type OfflineNote, type PendingChange } from "./store";

const id = () => typeof crypto !== "undefined" && "randomUUID" in crypto
  ? crypto.randomUUID() : `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Runs tasks one after another, so two callers can never interleave. */
function lock() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task);
    tail = run.catch(() => {});
    return run;
  };
}
/** One network pass at a time (a second one would create the same note twice). */
const network = lock();
/** Guards the local note + queue pair; never held across a request. */
const local = lock();

export function saveOfflineNote(note: Omit<OfflineNote,"sync_state"> & { sync_state?: OfflineNote["sync_state"] }) {
  return local(async () => {
    const current = await offlineStore.getNote(note.id);
    const next: OfflineNote = { ...note, server_id: current?.server_id ?? note.server_id, sync_state: "pending" };
    await offlineStore.putNote(next);
    const mine = (await offlineStore.getOutbox()).filter(change => change.note_id === note.id);
    if (next.server_id) {
      for (const change of mine) if (change.kind === "update") await offlineStore.removeChange(change.id);
      await offlineStore.enqueue({ id:id(), kind:"update", note_id:note.id, content:note.content, name:note.name, created_at:Date.now() });
    } else {
      const create = mine.find(change => change.kind === "create");
      await offlineStore.enqueue(create?.kind === "create"
        ? { ...create, name:note.name, content:note.content }
        : { id:id(), kind:"create", note_id:note.id, vault_id:note.vault_id, name:note.name, content:note.content, created_at:Date.now() });
    }
    return next;
  });
}

export function deleteOfflineNote(note: OfflineNote) {
  return local(async () => {
    const current = await offlineStore.getNote(note.id);
    await offlineStore.putNote({ ...note, ...current, deleted:true, sync_state:"pending", updated_at:new Date().toISOString() });
    await offlineStore.enqueue({ id:id(), kind:"delete", note_id:note.id, created_at:Date.now() });
  });
}

const base = (name: string) => name.replace(/\.md$/i, "");
const status = (error: unknown) => error instanceof ApiError ? error.status : 0;
const copyName = (title: string, n: number) => `${title} (offline copy${n > 1 ? ` ${n}` : ""})`;

/** Creates the note, coping with a title that is already taken. */
async function create(change: Extract<PendingChange, { kind: "create" }>) {
  const title = base(change.name);
  try {
    return { id: (await getApi().createNote(change.vault_id, title, change.content)).id, name: change.name };
  } catch (error) {
    if (status(error) !== 409) throw error;
    // An earlier attempt may have reached the server although its reply never reached us.
    const same = (await getApi().getNotes(change.vault_id))
      .find(n => n.name.toLowerCase() === `${title}.md`.toLowerCase() && (n.content === change.content || n.content === change.sent));
    if (same) return { id: same.id, name: change.name, content: same.content };
  }
  for (let n = 1; ; n++) {
    try {
      return { id: (await getApi().createNote(change.vault_id, copyName(title, n), change.content)).id, name: `${copyName(title, n)}.md` };
    } catch (error) { if (status(error) !== 409 || n >= 5) throw error; }
  }
}

/** Sends one queued change, then records the result without overwriting edits made while it was in flight. */
async function send(change: PendingChange, note: OfflineNote) {
  if (change.kind === "create" && !note.server_id) {
    // Remember what was sent, so a lost reply can be recognised on the retry.
    await local(async () => {
      const queued = (await offlineStore.getOutbox()).find(c => c.id === change.id);
      if (queued?.kind === "create") await offlineStore.enqueue({ ...queued, sent: change.content });
    });
    const made = await create(change);
    return local(async () => {
      const latest = (await offlineStore.getNote(change.note_id)) ?? note;
      const queued = (await offlineStore.getOutbox()).find(c => c.id === change.id);
      const sentContent = made.content ?? change.content;
      const name = latest.name === change.name ? made.name : latest.name;
      const edited = queued?.kind === "create" && !latest.deleted && (queued.content !== sentContent || queued.name !== change.name);
      if (edited) await offlineStore.enqueue({ id: change.id, kind:"update", note_id:change.note_id, content:queued.content, name, created_at:change.created_at });
      else await offlineStore.removeChange(change.id);
      await finish({ ...latest, name, server_id: made.id });
    });
  }
  if (change.kind === "update" && note.server_id) {
    const title = change.name ? base(change.name) : undefined;
    let name = change.name;
    try {
      await getApi().updateNote(note.server_id, change.content, title);
    } catch (error) {
      if (status(error) === 404) {
        // Deleted elsewhere while this device was editing it: keep the edit as a new note.
        return local(async () => {
          await offlineStore.enqueue({ id: change.id, kind:"create", note_id:change.note_id, vault_id:note.vault_id, name:change.name ?? note.name, content:change.content, created_at:change.created_at });
          await offlineStore.putNote({ ...note, server_id: undefined, sync_state:"pending" });
        });
      }
      if (status(error) !== 409 || !title) throw error;
      name = `${copyName(title, 1)}.md`;
      await getApi().updateNote(note.server_id, change.content, copyName(title, 1));
    }
    return local(async () => {
      await offlineStore.removeChange(change.id);
      const latest = (await offlineStore.getNote(change.note_id)) ?? note;
      await finish({ ...latest, name: latest.name === change.name && name ? name : latest.name });
    });
  }
  if (change.kind === "delete" && note.server_id) {
    try { await getApi().deleteNote(note.server_id); }
    catch (error) { if (status(error) !== 404) throw error; }
  }
  return local(async () => {
    await offlineStore.removeChange(change.id);
    await finish((await offlineStore.getNote(change.note_id)) ?? note);
  });
}

/** A note stays "pending" while anything is still queued for it. */
async function finish(note: OfflineNote) {
  const waiting = (await offlineStore.getOutbox()).some(c => c.note_id === note.id);
  await offlineStore.putNote({ ...note, sync_state: waiting ? "pending" : "synced" });
}

/** True when retrying later may work, so the whole queue should wait. */
const temporary = (error: unknown) => !(error instanceof ApiError)
  || error.kind !== "client" || [403, 408, 429].includes(error.status);

async function pass() {
  let synced = 0;
  const blocked = new Set<string>();
  const done = new Set<string>();
  while (typeof navigator === "undefined" || navigator.onLine) {
    // Read the queue afresh each time: it changes while requests are in flight.
    const change = (await offlineStore.getOutbox())
      .sort((a,b) => a.created_at-b.created_at || Number(b.kind === "create") - Number(a.kind === "create"))
      .find(c => !blocked.has(c.note_id) && !done.has(`${c.id}:${c.kind}`));
    if (!change) break;
    done.add(`${change.id}:${change.kind}`);
    const note = await offlineStore.getNote(change.note_id);
    if (!note) { await offlineStore.removeChange(change.id); continue; }
    try {
      await send(change, note);
      synced++;
    } catch (error) {
      await local(async () => offlineStore.putNote({ ...((await offlineStore.getNote(note.id)) ?? note), sync_state:"failed" }));
      if (temporary(error)) break; // Preserve ordering; retry on the next connection.
      blocked.add(note.id); // A rejected note must not hold up the others.
    }
  }
  return { synced, pending:(await offlineStore.getOutbox()).length };
}

export const syncOfflineNotes = (): Promise<{ synced:number; pending:number }> => network(pass);

export type MoveFailure = "unsynced" | "conflict" | "network" | "failed";

/**
 * Moves notes to another vault. Holds the sync lock, so no pass or cache refresh can interleave.
 * Pending edits go first, and a note with anything still unsent stays where it is.
 */
export function moveOfflineNotes(noteIds: string[], vaultId: string) {
  return network(async () => {
    await pass();
    await flushNoteMeta();
    const moved: string[] = [];
    const failed: MoveFailure[] = [];
    for (const noteId of noteIds) {
      try {
        const note = await offlineStore.getNote(noteId);
        const waiting = (await offlineStore.getOutbox()).some(c => c.note_id === noteId);
        if (waiting || (note && !note.server_id)) { failed.push("unsynced"); continue; }
        await getApi().moveNote(note?.server_id ?? noteId, vaultId);
        moved.push(noteId);
        clearPlace(noteId);
        // The server has moved it: if this write fails, the next refresh puts the cache right.
        if (note) await local(async () => offlineStore.putNote({ ...((await offlineStore.getNote(noteId)) ?? note), vault_id: vaultId })).catch(() => {});
      } catch (error) {
        failed.push(status(error) === 409 ? "conflict" : error instanceof ApiError && error.kind === "network" ? "network" : "failed");
      }
    }
    return { moved, failed };
  });
}

/**
 * Replaces the cached copy of a vault with the server's, keeping anything not yet synced.
 * `keep` holds ids shown in an open editor, which must not change underneath it.
 */
export function refreshVaultCache(vaultId: string, keep: string[] = [], signal?: AbortSignal) {
  return network(async () => {
    const fresh = await getApi().getNotes(vaultId, signal);
    return local(async () => {
      const cached = await offlineStore.getAllNotes(vaultId);
      const queued = new Set((await offlineStore.getOutbox()).map(c => c.note_id));
      const dirty = (n: OfflineNote) => queued.has(n.id) || !!n.deleted;
      const show: OfflineNote[] = [];
      const renamed: [string, string][] = [];
      const used = new Set<string>();
      for (const note of fresh) {
        const copies = cached.filter(n => n.id === note.id || n.server_id === note.id);
        const winner = copies.find(dirty) ?? copies.find(n => keep.includes(n.id));
        const rowId = winner?.id ?? note.id;
        const row: OfflineNote = winner && dirty(winner) ? winner
          : { ...note, id: rowId, vault_id: vaultId, server_id: note.id, sync_state:"synced" };
        used.add(rowId);
        await offlineStore.putNote(row);
        for (const copy of copies) {
          if (copy.id === rowId) continue;
          await offlineStore.removeNote(copy.id);
          used.add(copy.id);
          renamed.push([copy.id, rowId]);
          moveMeta(copy.id, rowId);
        }
        applyServerMeta(rowId, note);
        if (!row.deleted) show.push(row);
      }
      for (const note of cached) {
        if (used.has(note.id)) continue;
        if (queued.has(note.id) || keep.includes(note.id)) { if (!note.deleted) show.push(note); }
        else await offlineStore.removeNote(note.id); // Gone on the server.
      }
      show.sort((a,b) => b.updated_at.localeCompare(a.updated_at));
      return { notes: show, renamed };
    });
  });
}

/** Syncs now, on reconnecting and on returning to the app. `onDone` runs after each pass. */
export function watchSync(onDone?: () => void) {
  const run = () => void syncOfflineNotes().then(async (result) => { await flushNoteMeta(); onDone?.(); return result; }, () => {});
  const visible = () => { if (document.visibilityState === "visible") run(); };
  run();
  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", visible);
  return () => { window.removeEventListener("online", run); document.removeEventListener("visibilitychange", visible); };
}
