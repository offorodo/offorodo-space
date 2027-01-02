import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getApi } from "@/lib/api";
import { ApiError } from "@/lib/api/types";
import type { OfflineNote, PendingChange } from "./store";
import { deleteOfflineNote, moveOfflineNotes, refreshVaultCache, saveOfflineNote, syncOfflineNotes } from "./sync";

const db = vi.hoisted(() => ({ notes: new Map<string, unknown>(), outbox: new Map<string, unknown>() }));
vi.mock("@/lib/api", () => ({ getApi: vi.fn() }));
vi.mock("./store", () => ({
  offlineStore: {
    getNote: async (id: string) => db.notes.get(id),
    getAllNotes: async () => [...db.notes.values()],
    putNote: async (n: { id: string }) => { db.notes.set(n.id, n); },
    removeNote: async (id: string) => { db.notes.delete(id); },
    getOutbox: async () => [...db.outbox.values()],
    enqueue: async (c: { id: string }) => { db.outbox.set(c.id, c); },
    removeChange: async (id: string) => { db.outbox.delete(id); },
  },
}));

/** A small stand-in for the notes API, with its two real refusals: 409 and 404. */
const server = new Map<string, { id: string; name: string; content: string; updated_at: string }>();
let next = 0;
const refuse = (status: number) => new ApiError("client", "refused", status);
const taken = (name: string, except?: string) => [...server.values()].some(n => n.name === name && n.id !== except);
const api = {
  createNote: vi.fn(), updateNote: vi.fn(), deleteNote: vi.fn(), moveNote: vi.fn(),
  getNotes: vi.fn(async () => [...server.values()].map(n => ({ ...n }))),
};
function behave() {
  api.createNote.mockImplementation(async (_vault: string, title: string, content: string) => {
    if (taken(`${title}.md`)) throw refuse(409);
    const note = { id: `srv-${++next}`, name: `${title}.md`, content, updated_at: "2026-01-02" };
    server.set(note.id, note);
    return { id: note.id };
  });
  api.updateNote.mockImplementation(async (id: string, content: string, title?: string) => {
    const note = server.get(id);
    if (!note) throw refuse(404);
    if (title && taken(`${title}.md`, id)) throw refuse(409);
    server.set(id, { ...note, content, name: title ? `${title}.md` : note.name });
  });
  api.deleteNote.mockImplementation(async (id: string) => { if (!server.delete(id)) throw refuse(404); });
}

const draft = (id: string, content = "one", name = `${id}.md`) => ({ id, vault_id: "v", name, content, updated_at: "2026-01-01" });
const local = (id: string) => db.notes.get(id) as OfflineNote | undefined;
const queue = () => [...db.outbox.values()] as PendingChange[];
const onServer = () => [...server.values()].map(n => [n.name, n.content]);
const online = (value: boolean) => vi.stubGlobal("navigator", { onLine: value });

beforeEach(() => {
  db.notes.clear(); db.outbox.clear(); server.clear(); next = 0;
  vi.clearAllMocks(); behave();
  vi.mocked(getApi).mockReturnValue(api as unknown as ReturnType<typeof getApi>);
  online(true);
});
afterEach(() => vi.unstubAllGlobals());

describe("offline note sync", () => {
  it("creates, edits and renames offline as one note", async () => {
    online(false);
    await saveOfflineNote(draft("a"));
    await saveOfflineNote(draft("a", "two", "Renamed.md"));
    expect((await syncOfflineNotes()).pending).toBe(1);
    online(true);
    await syncOfflineNotes();
    expect(onServer()).toEqual([["Renamed.md", "two"]]);
    expect(local("a")?.sync_state).toBe("synced");
    expect(queue()).toEqual([]);
  });

  it("does not create twice when two syncs start together", async () => {
    await saveOfflineNote(draft("a"));
    await Promise.all([syncOfflineNotes(), syncOfflineNotes()]);
    expect(api.createNote).toHaveBeenCalledTimes(1);
  });

  it("keeps an edit made while the create was in flight", async () => {
    await saveOfflineNote(draft("a"));
    const real = api.createNote.getMockImplementation()!;
    api.createNote.mockImplementationOnce(async (...args) => {
      await saveOfflineNote(draft("a", "typed during the request"));
      return real(...args);
    });
    await syncOfflineNotes();
    expect(onServer()).toEqual([["a.md", "typed during the request"]]);
    expect(local("a")).toMatchObject({ content: "typed during the request", sync_state: "synced" });
  });

  it("recognises a create whose reply was lost", async () => {
    await saveOfflineNote(draft("a"));
    const real = api.createNote.getMockImplementation()!;
    api.createNote.mockImplementationOnce(async (...args) => { await real(...args); throw new ApiError("network", "lost"); });
    await syncOfflineNotes();
    await saveOfflineNote(draft("a", "edited afterwards"));
    await syncOfflineNotes();
    expect(onServer()).toEqual([["a.md", "edited afterwards"]]);
  });

  it("keeps both notes when the title is already used by another one", async () => {
    server.set("x", { id: "x", name: "a.md", content: "someone else", updated_at: "" });
    await saveOfflineNote(draft("a"));
    await syncOfflineNotes();
    expect(onServer()).toEqual([["a.md", "someone else"], ["a (offline copy).md", "one"]]);
    expect(queue()).toEqual([]);
  });

  it("keeps an edit to a note that was deleted elsewhere", async () => {
    db.notes.set("gone", { ...draft("gone"), server_id: "gone", sync_state: "synced" });
    await saveOfflineNote({ ...draft("gone", "still wanted"), server_id: "gone" });
    await syncOfflineNotes();
    expect(onServer()).toEqual([["gone.md", "still wanted"]]);
  });

  it("does not let one refused note block the rest", async () => {
    api.createNote.mockRejectedValueOnce(refuse(422));
    await saveOfflineNote(draft("bad"));
    await saveOfflineNote(draft("good"));
    await syncOfflineNotes();
    expect(onServer()).toEqual([["good.md", "one"]]);
    expect(local("bad")?.sync_state).toBe("failed");
  });

  it("waits, keeping order, when the server cannot be reached", async () => {
    api.createNote.mockRejectedValueOnce(new ApiError("network", "down"));
    await saveOfflineNote(draft("a"));
    await saveOfflineNote(draft("b"));
    expect((await syncOfflineNotes()).pending).toBe(2);
    expect(api.createNote).toHaveBeenCalledTimes(1);
    await syncOfflineNotes();
    expect(server.size).toBe(2);
  });

  it("deletes offline, including a note the server never saw", async () => {
    server.set("s", { id: "s", name: "s.md", content: "x", updated_at: "" });
    db.notes.set("s", { ...draft("s"), server_id: "s", sync_state: "synced" });
    online(false);
    await deleteOfflineNote(local("s")!);
    await saveOfflineNote(draft("new"));
    await deleteOfflineNote(local("new")!);
    online(true);
    await syncOfflineNotes();
    expect(server.size).toBe(0);
    expect(queue()).toEqual([]);
  });
});

describe("refreshing the cache", () => {
  it("replaces the local id with the server id, leaving no duplicate", async () => {
    await saveOfflineNote(draft("a"));
    await syncOfflineNotes();
    const result = await refreshVaultCache("v");
    expect(result.notes.map(n => n.id)).toEqual(["srv-1"]);
    expect([...db.notes.keys()]).toEqual(["srv-1"]);
    expect(result.renamed).toEqual([["a", "srv-1"]]);
  });

  it("leaves the id of a note that is open in the editor", async () => {
    await saveOfflineNote(draft("a"));
    await syncOfflineNotes();
    const result = await refreshVaultCache("v", ["a"]);
    expect(result.notes.map(n => n.id)).toEqual(["a"]);
    expect(result.renamed).toEqual([]);
  });

  it("does not overwrite an unsynced edit or bring back an unsynced delete", async () => {
    for (const id of ["edit", "del"]) {
      server.set(id, { id, name: `${id}.md`, content: "old", updated_at: "" });
      db.notes.set(id, { ...draft(id, "old"), server_id: id, sync_state: "synced" });
    }
    await saveOfflineNote({ ...draft("edit", "new"), server_id: "edit" });
    await deleteOfflineNote(local("del")!);
    const result = await refreshVaultCache("v");
    expect(result.notes.map(n => n.content)).toEqual(["new"]);
    expect(local("edit")?.content).toBe("new");
    expect(local("del")?.deleted).toBe(true);
  });

  it("drops notes removed on the server but keeps ones not yet sent", async () => {
    db.notes.set("old", { ...draft("old"), server_id: "old", sync_state: "synced" });
    await saveOfflineNote(draft("unsent"));
    const result = await refreshVaultCache("v");
    expect(result.notes.map(n => n.id)).toEqual(["unsent"]);
    expect(local("old")).toBeUndefined();
  });
});

describe("moving notes to another vault", () => {
  it("sends pending edits first, then moves the cached copy", async () => {
    await saveOfflineNote(draft("a"));
    await syncOfflineNotes();
    await saveOfflineNote({ ...local("a")!, content: "two" });
    expect(await moveOfflineNotes(["a"], "w")).toEqual({ moved: ["a"], failed: [] });
    expect(api.updateNote.mock.invocationCallOrder[0]).toBeLessThan(api.moveNote.mock.invocationCallOrder[0]!);
    expect(api.moveNote).toHaveBeenCalledWith("srv-1", "w");
    expect(local("a")).toMatchObject({ vault_id: "w", content: "two", server_id: "srv-1" });
  });

  it("leaves a note that never reached the server", async () => {
    await saveOfflineNote(draft("a"));
    api.createNote.mockRejectedValue(new ApiError("network", "down"));
    expect(await moveOfflineNotes(["a"], "w")).toEqual({ moved: [], failed: ["unsynced"] });
    expect(api.moveNote).not.toHaveBeenCalled();
    expect(local("a")!.vault_id).toBe("v");
  });

  it("keeps the note in place when the server refuses the title", async () => {
    await saveOfflineNote(draft("a"));
    await syncOfflineNotes();
    api.moveNote.mockRejectedValue(refuse(409));
    expect(await moveOfflineNotes(["a"], "w")).toEqual({ moved: [], failed: ["conflict"] });
    expect(local("a")!.vault_id).toBe("v");
  });
});
