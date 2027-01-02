/**
 * Persistent offline workspace storage.
 *
 * IndexedDB is the web fallback used by the Android WebView as well. The Android
 * packaging step can replace this adapter with encrypted native SQLite without
 * changing the NotesPanel-facing API.
 */
export type OfflineNote = {
  id: string; vault_id: string; name: string; content: string;
  updated_at: string; sync_state: "synced" | "pending" | "failed";
  deleted?: boolean; server_id?: string;
};
export type OfflineVault = { id: string; name: string };
export type PendingChange =
  | { id: string; kind: "create"; note_id: string; vault_id: string; name: string; content: string; created_at: number; sent?: string }
  | { id: string; kind: "update"; note_id: string; content: string; name?: string; created_at: number }
  | { id: string; kind: "delete"; note_id: string; created_at: number };

const DB_NAME = "offorodo-space-offline";
const DB_VERSION = 1;
const STORES = ["notes", "vaults", "outbox", "preferences"] as const;
type StoreName = typeof STORES[number];

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("offline_storage_unavailable"));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("notes")) {
        const store = db.createObjectStore("notes", { keyPath: "id" });
        store.createIndex("vault_id", "vault_id");
      }
      if (!db.objectStoreNames.contains("vaults")) db.createObjectStore("vaults", { keyPath: "id" });
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" });
      if (!db.objectStoreNames.contains("preferences")) db.createObjectStore("preferences", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("offline_storage_open_failed"));
  });
}

async function request<T>(store: StoreName, mode: IDBTransactionMode, run: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = run(tx.objectStore(store));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("offline_storage_request_failed"));
      tx.onabort = () => reject(tx.error ?? new Error("offline_storage_transaction_aborted"));
    });
  } finally { db.close(); }
}

export const offlineStore = {
  async getNotes(vaultId: string): Promise<OfflineNote[]> {
    const rows = await request<OfflineNote[]>("notes", "readonly", s => s.index("vault_id").getAll(vaultId));
    return rows.filter(n => !n.deleted).sort((a,b) => b.updated_at.localeCompare(a.updated_at));
  },
  getAllNotes(vaultId: string) { return request<OfflineNote[]>("notes", "readonly", s => s.index("vault_id").getAll(vaultId)); },
  removeNote(id: string) { return request<undefined>("notes", "readwrite", s => s.delete(id)); },
  putNote(note: OfflineNote) { return request<IDBValidKey>("notes", "readwrite", s => s.put(note)); },
  async getNote(id: string) { return request<OfflineNote | undefined>("notes", "readonly", s => s.get(id)); },
  async putVaults(vaults: OfflineVault[]) {
    const db = await openDb();
    try {
      await new Promise<void>((resolve,reject) => {
        const tx = db.transaction("vaults","readwrite");
        const store = tx.objectStore("vaults");
        store.clear();
        vaults.forEach(v => store.put(v));
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  },
  getVaults() { return request<OfflineVault[]>("vaults","readonly",s => s.getAll()); },
  enqueue(change: PendingChange) { return request<IDBValidKey>("outbox","readwrite",s => s.put(change)); },
  getOutbox() { return request<PendingChange[]>("outbox","readonly",s => s.getAll()); },
  removeChange(id: string) { return request<undefined>("outbox","readwrite",s => s.delete(id)); },
  async setPreference(key: string, value: unknown) {
    return request<IDBValidKey>("preferences","readwrite",s => s.put({key,value}));
  },
  removePreferences(prefix: string) { return request<undefined>("preferences","readwrite",s => s.delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`))); },
  async getPreference<T>(key: string): Promise<T | undefined> {
    const row = await request<{key:string;value:T} | undefined>("preferences","readonly",s => s.get(key));
    return row?.value;
  },
};
