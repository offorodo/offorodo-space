import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getApi } from "@/lib/api";
import { offlineStore, type OfflineNote, type PendingChange } from "./store";
import { syncOfflineNotes } from "./sync";

vi.mock("@/lib/api", () => ({ getApi: vi.fn() }));
vi.mock("./store", () => ({
  offlineStore: {
    getNote: vi.fn(),
    putNote: vi.fn(),
    getOutbox: vi.fn(),
    removeChange: vi.fn(),
  },
}));

const store = vi.mocked(offlineStore);
const createNote = vi.fn();

describe("syncOfflineNotes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("navigator", { onLine: true });
    vi.mocked(getApi).mockReturnValue({ createNote } as unknown as ReturnType<typeof getApi>);
    createNote.mockResolvedValue({ id: "server-note-123" });
    store.removeChange.mockResolvedValue(undefined);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("keeps the server ID after creating an offline note, preventing duplicate creates", async () => {
    const change: PendingChange = {
      id: "change-1",
      kind: "create",
      note_id: "local-note-1",
      vault_id: "vault-1",
      name: "Offline note.md",
      content: "Saved offline",
      created_at: 1,
    };
    let saved: OfflineNote = {
      id: "local-note-1",
      vault_id: "vault-1",
      name: "Offline note.md",
      content: "Saved offline",
      updated_at: new Date(1).toISOString(),
      sync_state: "pending",
    };

    store.getOutbox.mockResolvedValueOnce([change]).mockResolvedValue([]);
    store.getNote.mockImplementation(async () => saved);
    store.putNote.mockImplementation(async note => {
      saved = note;
      return "local-note-1" as IDBValidKey;
    });

    await syncOfflineNotes();
    expect(saved.server_id).toBe("server-note-123");
    expect(saved.sync_state).toBe("synced");

    await syncOfflineNotes();
    expect(createNote).toHaveBeenCalledTimes(1);
  });
});
