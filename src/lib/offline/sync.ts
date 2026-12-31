import { getApi } from "@/lib/api";
import { offlineStore, type OfflineNote, type PendingChange } from "./store";

const id = () => typeof crypto !== "undefined" && "randomUUID" in crypto
  ? crypto.randomUUID() : `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export async function saveOfflineNote(note: Omit<OfflineNote,"sync_state"> & { sync_state?: OfflineNote["sync_state"] }) {
  const current = await offlineStore.getNote(note.id);
  const next: OfflineNote = { ...note, sync_state: "pending" };
  await offlineStore.putNote(next);
  const pending = await offlineStore.getOutbox();
  if (current?.server_id) {
    for (const change of pending) if (change.kind === "update" && change.note_id === note.id) await offlineStore.removeChange(change.id);
    await offlineStore.enqueue({ id:id(), kind:"update", note_id:note.id, content:note.content, name:note.name, created_at:Date.now() });
  } else {
    const existingCreate = pending.find(change => change.kind === "create" && change.note_id === note.id);
    if (existingCreate?.kind === "create") {
      await offlineStore.enqueue({ ...existingCreate, name:note.name, content:note.content });
    } else {
      await offlineStore.enqueue({ id:id(), kind:"create", note_id:note.id, vault_id:note.vault_id, name:note.name, content:note.content, created_at:Date.now() });
    }
  }
  return next;
}

export async function deleteOfflineNote(note: OfflineNote) {
  await offlineStore.putNote({ ...note, deleted:true, sync_state:"pending", updated_at:new Date().toISOString() });
  await offlineStore.enqueue({ id:id(), kind:"delete", note_id:note.id, created_at:Date.now() });
}

export async function syncOfflineNotes(): Promise<{ synced:number; pending:number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return { synced:0, pending:(await offlineStore.getOutbox()).length };
  const queue = (await offlineStore.getOutbox()).sort((a,b) => a.created_at-b.created_at);
  let synced = 0;
  for (const change of queue) {
    const note = await offlineStore.getNote(change.note_id);
    if (!note) { await offlineStore.removeChange(change.id); continue; }
    let syncedNote = note;
    try {
      if (change.kind === "create") {
        if (!syncedNote.server_id) {
          const made = await getApi().createNote(change.vault_id, change.name.replace(/\.md$/i,""), change.content);
          syncedNote = { ...syncedNote, server_id:made.id };
        }
      } else if (change.kind === "update") {
        if (syncedNote.server_id) await getApi().updateNote(syncedNote.server_id, change.content, change.name?.replace(/\.md$/i,""));
      } else if (change.kind === "delete" && syncedNote.server_id) {
        await getApi().deleteNote(syncedNote.server_id);
      }
      if (change.kind === "delete") {
        // Keep a tombstone until the next successful vault refresh.
        await offlineStore.putNote({ ...syncedNote, deleted:true, sync_state:"synced" });
      } else {
        await offlineStore.putNote({ ...syncedNote, sync_state:"synced" });
      }
      await offlineStore.removeChange(change.id);
      synced++;
    } catch {
      await offlineStore.putNote({ ...note, sync_state:"failed" });
      break; // Preserve ordering; retry the remaining queue on the next connection.
    }
  }
  return { synced, pending:(await offlineStore.getOutbox()).length };
}

export function watchConnectivity(onChange: (online:boolean) => void) {
  const online = () => { onChange(true); void syncOfflineNotes(); };
  const offline = () => onChange(false);
  window.addEventListener("online", online);
  window.addEventListener("offline", offline);
  return () => { window.removeEventListener("online",online); window.removeEventListener("offline",offline); };
}
