"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { flushSync } from "react-dom";
import { NotePopup } from "./NotePopup";
import { readOpenNote, saveOpenNote } from "@/lib/resume";
import { glide, leave } from "./noteMotion";
import { PinDialog } from "./PinDialog";
import { LockedPreview } from "./LockedPreview";
import { addLock, readLocks, removeLock, type Locks } from "@/lib/noteLock";
import "./note-tints.css";
import "./note-views.css";
import "./bookmark-folders.css";
import { FolderDialog, NoteFolderCard } from "./BookmarkFolder";
import { useDragArrange, type Drop } from "./useDragArrange";
import { byPlace, folderOf, freeName, group, move, renumber } from "@/lib/bookmarkFolders";
import { flushNoteMeta, markMeta, readTints, saveTint, readPlaces, savePlaces, type Place } from "@/lib/noteMeta";
import { TINTS } from "@/lib/noteTints";
import { Icon, IconButton } from "./icons";
import { getApi } from "@/lib/api";
import { offlineStore, type OfflineNote } from "@/lib/offline/store";
import { deleteOfflineNote, moveOfflineNotes, refreshVaultCache, saveOfflineNote, syncOfflineNotes } from "@/lib/offline/sync";
import { pickVault, readVault, saveVault } from "@/lib/vaultChoice";
import { Button, Field, Skeleton, Empty } from "./ui";
import { Head, Search, matches, ErrorNote, CopyButton, useHomepageNotes } from "./library";
import { useCreate } from "./Shortcuts";
import { useAccess } from "./Access";
import { MAX_BODY, plainText } from "@/lib/homeNotes";

type Vault = { id: string; name: string };
type Note = { id: string; name: string; content: string; updated_at: string };

// The owner's notes as last shown, so coming back to this page needs no loading state.
let lastSeen: { vaults: Vault[]; vaultId: string; notes: Note[] } | null = null;

export function NotesPanel() {
  const { guest } = useAccess();
  const seen = guest ? null : lastSeen;
  const [vaults, setVaults] = useState<Vault[]>(seen?.vaults ?? []);
  const [vaultId, setVaultId] = useState(seen?.vaultId ?? "");
  const [notes, setNotes] = useState<Note[]>(seen?.notes ?? []);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [vaultName, setVaultName] = useState("Personal");
  const [newVault, setNewVault] = useState(false);
  const [loading, setLoading] = useState(!seen);
  useEffect(() => { if (!guest && vaults.length) lastSeen = { vaults, vaultId, notes }; }, [guest, vaults, vaultId, notes]);
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState("");
  const [adding, setAdding] = useState(false);
  const [createdId, setCreatedId] = useState("");
  const home = useHomepageNotes(setError);
  const [locks, setLocks] = useState<Locks>({});
  const [guestLocks, setGuestLocks] = useState<Record<string, boolean>>({});
  const [asking, setAsking] = useState<Note | null>(null);
  // The locked note whose PIN was entered, until it is closed.
  const [unlocked, setUnlocked] = useState("");
  const isLocked = (id: string) => guest ? !!guestLocks[id] : !!locks[id];
  // A note locked in another tab locks here too.
  useEffect(() => {
    if (guest) return;
    setLocks(readLocks());
    const sync = () => setLocks(readLocks());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [guest]);
  function unlockForGood(id: string) {
    if (guest) return;
    try { setLocks(removeLock(id)); markMeta(id, "lock"); void flushNoteMeta(); } catch { setError("This browser would not remove the lock."); }
  }
  async function pinEntered(pin: string) {
    if (guest) return;
    const note = asking!;
    setAsking(null);
    setUnlocked(note.id);
    try {
      setLocks(await addLock(note.id, pin));
      markMeta(note.id, "lock"); void flushNoteMeta();
      if (home.has(note.id)) await home.unpublish(note.id);
    } catch { setError("This browser would not save the lock."); }
  }
  // Masonry: each card spans as many 2px rows as it is tall, so order stays left to right.
  const masonry = useCallback((list: HTMLUListElement | null) => {
    if (!list) return;
    const sizes = new ResizeObserver((entries) => entries.forEach(({ target }) => {
      const card = target as HTMLElement;
      card.style.gridRowEnd = `span ${Math.ceil((card.offsetHeight + parseFloat(getComputedStyle(card).marginBottom)) / 2)}`;
    }));
    const watch = () => Array.from(list.children).forEach((card) => sizes.observe(card));
    const cards = new MutationObserver(watch);
    cards.observe(list, { childList: true });
    watch();
    return () => { sizes.disconnect(); cards.disconnect(); };
  }, []);
  // How the notes look: "list" is the cards with actions, "grid" is compact tiles. Kept on this device.
  const [view, setView] = useState<"list" | "grid">("list");
  useEffect(() => {
    try { if (localStorage.getItem("notes:view") === "grid") setView("grid"); } catch { /* storage blocked */ }
  }, []);
  function switchView() {
    const next = view === "grid" ? "list" : "grid";
    // Cross-fade between the two layouts where the browser can.
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(() => flushSync(() => setView(next)));
    else setView(next);
    try { localStorage.setItem("notes:view", next); } catch { /* storage blocked */ }
  }
  // Long press (or right click) starts picking notes; taps then add and remove them.
  const [picked, setPicked] = useState<string[]>([]);
  const press = useRef({ timer: 0, x: 0, y: 0, held: false, touch: false });
  const cancelPress = () => clearTimeout(press.current.timer);
  function hold(id: string) {
    cancelPress();
    press.current.held = true;
    if (guest) return;
    // Locked notes cannot be deleted without the PIN, here as on their own cards.
    if (isLocked(id)) { setError("Locked notes cannot be selected. Remove the lock first."); return; }
    setPicked((old) => old.includes(id) ? old : [...old, id]);
  }
  const togglePick = (id: string) => {
    if (isLocked(id)) return;
    setPicked((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]);
  };
  const picking = picked.length > 0;
  useEffect(() => {
    if (!picking) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setPicked([]); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [picking]);
  useEffect(() => { setPicked([]); }, [vaultId]);
  // The list of vaults to move the selection to.
  const [choosing, setChoosing] = useState(false);
  useEffect(() => { if (!picking) setChoosing(false); }, [picking]);
  useEffect(() => () => clearTimeout(press.current.timer), []);
  // Pins and the unsaved new note stay in this browser; the API has no field for them.
  const [pins, setPins] = useState<string[]>([]);
  // Colours and locks sync through the server; this browser keeps a copy for offline use.
  const [tints, setTints] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!guest) setTints(readTints());
  }, [guest]);
  function setTint(id: string, tint: string) {
    if (guest) return;
    setTints({ ...tints, [id]: tint });
    saveTint(id, tint);
    markMeta(id, "color");
    void flushNoteMeta();
  }
  // Folders and hand-arranged order sync the same way.
  const [places, setPlaces] = useState<Record<string, Place>>({});
  useEffect(() => { if (!guest) setPlaces(readPlaces()); }, [guest]);
  const [openName, setOpenName] = useState<string | null>(null);
  const returnTo = useRef<string | null>(null);
  useEffect(() => { setOpenName(null); returnTo.current = null; }, [vaultId]);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    // Pins and drafts in this browser belong to the owner.
    if (guest) return;
    try {
      setPins(JSON.parse(localStorage.getItem("notes:pins") ?? "[]") as string[]);
      const draft = JSON.parse(localStorage.getItem("notes:draft") ?? "null") as { title: string; content: string } | null;
      if (draft) { setTitle(draft.title); setContent(draft.content); }
    } catch { /* storage blocked */ }
    setRestored(true);
  }, [guest]);
  useEffect(() => {
    if (!restored || guest) return;
    try {
      if (title || content) localStorage.setItem("notes:draft", JSON.stringify({ title, content }));
      else localStorage.removeItem("notes:draft");
    } catch { /* storage blocked */ }
  }, [restored, guest, title, content]);
  function togglePin(id: string) {
    if (guest) return;
    const next = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id];
    glide(() => setPins(next));
    try { localStorage.setItem("notes:pins", JSON.stringify(next)); } catch { /* storage blocked */ }
  }

  const asNote = (row: OfflineNote): Note => ({ id: row.id, name: row.name, content: row.content, updated_at: row.updated_at });
  const syncNow = useCallback(async () => {
    if (guest) return { synced: 0, pending: 0 };
    const result = await syncOfflineNotes();
    setPendingCount(result.pending);
    return result;
  }, [guest]);
  const refreshVaults = useCallback(async () => {
    const cached = guest ? [] : await offlineStore.getVaults().catch(() => []);
    // The note being reopened decides first, then the vault last used here.
    const choose = (list: Vault[]) => setVaultId(current => pickVault(list, reopen.current?.vault, guest ? "" : readVault(), current));
    if (cached.length) { setVaults(cached); choose(cached); setLoading(false); }
    try {
      const fresh = await getApi().getVaults();
      if (!guest) await offlineStore.putVaults(fresh);
      setVaults(fresh); choose(fresh);
    } catch {
      if (!cached.length) setError(guest ? "Could not load vaults." : "Connect to the internet once to load your vaults.");
    } finally { setLoading(false); }
  }, [guest]);
  useEffect(() => { void refreshVaults(); }, [refreshVaults]);
  // The editor keeps the id it opened with, so a refresh must not re-key that note.
  const editing = useRef<string[]>([]);
  editing.current = [openId, createdId].filter(Boolean);
  // Pins are stored by note id, so they follow a note that gets its server id (colours and locks move in the sync).
  const follow = useCallback((renamed: [string, string][]) => {
    if (guest || !renamed.length) return;
    try {
      const swap = new Map(renamed);
      const pinned = (JSON.parse(localStorage.getItem("notes:pins") ?? "[]") as string[]).map((x) => swap.get(x) ?? x);
      localStorage.setItem("notes:pins", JSON.stringify(pinned));
      setPins(pinned);
      setUnlocked((open) => swap.get(open) ?? open);
    } catch { /* storage blocked */ }
  }, [guest]);
  const refreshNotes = useCallback(async (id: string, signal?: AbortSignal) => {
    if (guest) {
      try {
        const fresh = await getApi().getNotes(id, signal);
        if (signal?.aborted) return;
        const nextTints: Record<string, string> = {};
        const nextLocks: Record<string, boolean> = {};
        const nextPlaces: Record<string, Place> = {};
        for (const n of fresh) {
          if (n.color) nextTints[n.id] = n.color;
          if (n.locked) nextLocks[n.id] = true;
          if (n.folder || n.sort) nextPlaces[n.id] = { folder: n.folder ?? "", sort: n.sort ?? 0 };
        }
        setTints(nextTints); setGuestLocks(nextLocks); setPlaces(nextPlaces);
        setNotes(fresh.map((n) => ({ id: n.id, name: n.name, content: n.content, updated_at: n.updated_at })));
        setError("");
      } catch {
        if (!signal?.aborted) setError("Could not load notes.");
      }
      return;
    }
    const cached = await offlineStore.getNotes(id).catch(() => []);
    if (!signal?.aborted) setNotes(cached.map(asNote).sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
    try {
      await syncNow();
      const fresh = await refreshVaultCache(id, editing.current, signal);
      if (signal?.aborted) return;
      follow(fresh.renamed);
      setTints(readTints()); setLocks(readLocks()); setPlaces(readPlaces());
      void flushNoteMeta();
      setNotes(fresh.notes.map(asNote));
      setError("");
    } catch {
      if (!signal?.aborted && !cached.length) setError("Notes are not cached yet. Connect once to sync them.");
    }
  }, [guest, syncNow, follow]);
  useEffect(() => {
    setOpenId(""); setError("");
    if (!vaultId) { setNotes([]); return; }
    const controller = new AbortController();
    void refreshNotes(vaultId, controller.signal);
    return () => controller.abort();
  }, [vaultId, refreshNotes]);
  useEffect(() => {
    setOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    if (!guest) void offlineStore.getOutbox().then(items => setPendingCount(items.length)).catch(() => {});
    const online = () => { setOnline(true); if (vaultId) void refreshNotes(vaultId); };
    const offline = () => setOnline(false);
    // The shell syncs in the background; keep the waiting count in step.
    const synced = () => { if (!guest) void offlineStore.getOutbox().then(items => setPendingCount(items.length)).catch(() => {}); };
    // Pick up colours and locks changed on another device when this one comes back into view.
    const visible = () => { if (document.visibilityState === "visible" && vaultId) void refreshNotes(vaultId); };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    window.addEventListener("notes-synced", synced);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.removeEventListener("notes-synced", synced);
    };
  }, [guest, vaultId, refreshNotes]);

  const open = notes.find((n) => n.id === openId);
  async function remove(note: Note) {
    if (guest) return;
    setError("");
    try {
      const cached = await offlineStore.getNote(note.id);
      if (cached) { await deleteOfflineNote(cached); void syncNow(); }
      else await getApi().deleteNote(note.id);
      // Close the dialog first, so the card can be seen leaving.
      const open = openId === note.id || createdId === note.id;
      if (openId === note.id) setOpenId("");
      if (createdId === note.id) setAdding(false);
      await leave(note.id, open ? 260 : 0);
      glide(() => setNotes((old) => old.filter((n) => n.id !== note.id)));
      void home.unpublish(note.id);
      // Only this device forgets the lock: a note restored from Trash stays locked.
      if (locks[note.id]) setLocks(removeLock(note.id));
    } catch { setError("Could not delete this note."); }
  }
  async function removePicked() {
    if (guest) return;
    const chosen = notes.filter((n) => picked.includes(n.id) && !isLocked(n.id));
    if (!chosen.length || !window.confirm(`Delete ${chosen.length} note${chosen.length === 1 ? "" : "s"}?`)) return;
    setError("");
    setPicked([]);
    const gone: string[] = [];
    for (const note of chosen) {
      try {
        const cached = await offlineStore.getNote(note.id);
        if (cached) await deleteOfflineNote(cached);
        else await getApi().deleteNote(note.id);
        gone.push(note.id);
      } catch { /* reported below */ }
    }
    void syncNow();
    await Promise.all(gone.map((id) => leave(id, 0)));
    glide(() => setNotes((old) => old.filter((n) => !gone.includes(n.id))));
    for (const id of gone) await home.unpublish(id);
    if (gone.length < chosen.length) setError(`Could not delete ${chosen.length - gone.length} of the notes.`);
  }
  async function movePicked(target: Vault) {
    if (guest) return;
    const ids = notes.filter((n) => picked.includes(n.id) && !isLocked(n.id)).map((n) => n.id);
    setChoosing(false);
    if (!ids.length) return;
    // The message sits at the top of the page.
    const tell = (message: string) => { setError(message); window.scrollTo({ top: 0, behavior: "smooth" }); };
    if (!navigator.onLine) return tell("You're offline. Connect to the internet to move notes.");
    setError("");
    setPicked([]);
    try {
      const { moved, failed } = await moveOfflineNotes(ids, target.id);
      setPlaces(readPlaces());
      await Promise.all(moved.map((id) => leave(id, 0)));
      glide(() => setNotes((old) => old.filter((n) => !moved.includes(n.id))));
      const why = {
        unsynced: "not synced yet. Wait for syncing to finish, then try again",
        conflict: `“${target.name}” already has a note with the same title`,
        network: "could not reach the server",
        failed: "the move failed",
      };
      if (failed.length) tell(`${failed.length} of ${ids.length} not moved: ${[...new Set(failed)].map((f) => why[f]).join("; ")}.`);
    } catch { tell("Could not move the notes. Try again."); }
  }
  async function togglePublish(note: Note) {
    if (guest) return;
    setError("");
    if (home.has(note.id)) return home.unpublish(note.id);
    const name = note.name.replace(/\.md$/i, "");
    const cut = plainText(note.content).length > MAX_BODY ? ` Only the first ${MAX_BODY} characters will be shown.` : "";
    if (!window.confirm(`Publish “${name}” to your public homepage? Anyone can read it.${cut}`)) return;
    await home.publish(note);
  }
  function download(note: Note) {
    const url = URL.createObjectURL(new Blob([note.content], { type: "text/markdown" }));
    Object.assign(document.createElement("a"), { href: url, download: note.name }).click();
    URL.revokeObjectURL(url);
  }
  async function importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > 524288) { setError("Notes are limited to 512 KiB."); return; }
    const text = await file.text();
    setTitle(file.name.replace(/\.md$/i, "")); setContent(text);
    return { title: file.name.replace(/\.md$/i, ""), text };
  }
  async function createVault() {
    setBusy(true); setError("");
    try {
      const vault = await getApi().createVault(vaultName.trim());
      if (!guest) await offlineStore.putVaults([...vaults, vault]);
      setVaults((old) => [...old, vault]); setVaultId(vault.id); setNewVault(false);
      if (!guest) saveVault(vault.id);
    } catch { setError("Could not create the vault. Check the name and try again."); }
    finally { setBusy(false); }
  }
  // Reopen the note that was open when the Android app was closed.
  const reopen = useRef<{ vault: string; id: string } | null | undefined>(undefined);
  useEffect(() => {
    if (reopen.current === undefined) {
      reopen.current = readOpenNote() ?? null;
      if (reopen.current) setVaultId(reopen.current.vault);
    }
  }, []);
  useEffect(() => {
    const want = reopen.current;
    if (want && notes.some((x) => x.id === want.id)) { reopen.current = null; setOpenId(want.id); }
  }, [notes]);
  const startNote = () => { setOpenId(""); setCreatedId(""); setError(""); setAdding(true); };
  useEffect(() => { if (openId && vaultId) saveOpenNote({ vault: vaultId, id: openId }); }, [openId, vaultId]);
  const current = adding
    ? notes.find((n) => n.id === createdId) ?? { id: "", name: title, content, updated_at: new Date().toISOString() }
    : open;

  useCreate("note", startNote, !loading && vaults.length > 0);
  const shown = notes.filter(x => matches(query, x.name, isLocked(x.id) ? "" : x.content)).sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)));
  const noteCard = (note: Note) => <li data-note={note.id} data-drag={note.id} data-picked={picked.includes(note.id) || undefined} className="note-card" data-size={isLocked(note.id) ? "m" : note.content.length < 120 ? "s" : note.content.length < 500 ? "m" : "l"} data-tint={tints[note.id] ?? ""} key={note.id}>
          <button type="button" className="note-main" aria-pressed={picking ? picked.includes(note.id) : undefined}
            onPointerDown={(e) => {
              cancelPress();
              press.current = { timer: 0, x: e.clientX, y: e.clientY, held: false, touch: e.pointerType !== "mouse" };
              // While cards can be dragged, a finger's long press is the drag's to handle.
              if (!guest && e.button === 0 && !(dragging && press.current.touch) && openName === null) press.current.timer = window.setTimeout(() => hold(note.id), 450);
            }}
            onPointerMove={(e) => { if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10) cancelPress(); }}
            onPointerUp={cancelPress} onPointerCancel={cancelPress} onPointerLeave={cancelPress}
            onContextMenu={(e) => { if (!guest) { e.preventDefault(); if (!(dragging && press.current.touch) && openName === null) hold(note.id); } }}
            onClick={() => {
              // The click that ends a long press has already been handled.
              if (press.current.held) { press.current.held = false; return; }
              if (picking) togglePick(note.id);
              else openNote(note.id);
            }}>
            {pins.includes(note.id) && <span className="note-pinned" aria-label="Pinned"><Icon name="pin" /></span>}
            <strong>{note.name.replace(/\.md$/i, "")}</strong>
            {isLocked(note.id) ? <LockedPreview /> : <span className="note-text">{plainText(note.content.slice(0, 900)) || "Empty note"}</span>}
            <small className="note-date">{new Date(note.updated_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}{home.has(note.id) && " · On homepage"}</small>
          </button>
          <div className="note-foot">
            <span className="note-actions">
              {!guest && <IconButton icon="pin" label={pins.includes(note.id) ? "Unpin" : "Pin to top"} aria-pressed={pins.includes(note.id)} onClick={() => togglePin(note.id)} />}
              {!isLocked(note.id) && <>
                {!guest && <IconButton icon={home.has(note.id) ? "homeOff" : "home"} label={home.has(note.id) ? "Remove from homepage" : "Publish to homepage"} aria-pressed={home.has(note.id)} disabled={home.busy} onClick={() => void togglePublish(note)} />}
                <CopyButton text={note.content} label="Copy text" icon="copy" />
                {!guest && <IconButton icon="edit" label="Edit" onClick={() => openNote(note.id)} />}
                <IconButton icon="download" label="Export .md" onClick={() => download(note)} />
                {!guest && !!places[note.id]?.folder && <IconButton icon="folderOut" label="Remove from folder" onClick={() => takeOut(note.id)} />}
                {!guest && <IconButton icon="trash" label="Delete" className="danger" onClick={() => void remove(note)} />}
              </>}
            </span>
          </div>
        </li>;

  // The bookmark folder rules, fed with each note's saved place. Unarranged notes keep their usual order.
  const foldable = (list: Note[], from: Record<string, Place>) => list.map((note) => ({
    id: note.id, note, category: "", updated_at: "", sort_order: from[note.id]?.sort ?? 0,
    tags_json: from[note.id]?.folder ? JSON.stringify([`folder:${from[note.id]!.folder}`]) : "[]",
  }));
  const inPlace = (list: Note[], from: Record<string, Place>) =>
    foldable(list, from).sort(byPlace).sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)));
  const all = group(inPlace(notes, places));
  const names = all.flatMap((e) => e.folder === null ? [] : [e.folder]);
  const searching = !!query.trim();
  const entries = searching ? inPlace(shown, places).map((x) => ({ key: x.id, folder: null, items: [x] })) : group(inPlace(shown, places));
  const opened = openName === null ? null : all.find((e) => e.folder === openName) ?? null;
  const dragging = !guest && !searching && !picking;

  function arrange(changes: Map<string, Partial<Place>>) {
    if (guest || !changes.size) return;
    // Read the saved copy, so quick successive drags build on each other.
    const next = { ...readPlaces() };
    for (const [id, change] of changes) { next[id] = Object.assign({ folder: "", sort: 0 }, next[id], change); markMeta(id, "place"); }
    savePlaces(next);
    setPlaces(next);
    void flushNoteMeta();
  }
  const flat = () => group(inPlace(notes, readPlaces())).flatMap((e) => e.items);
  /** The changes that put these ids in this order. */
  function ordering(ids: string[], list: ReturnType<typeof flat>) {
    const byId = new Map(list.map((x) => [x.id, x]));
    return new Map<string, Partial<Place>>([...renumber(ids.map((id) => byId.get(id)!))].map(([id, sort]) => [id, { sort }]));
  }
  function dropped(drop: Drop) {
    const list = flat(), ids = list.map((x) => x.id);
    const block = (key: string) => list.filter((x) => key.startsWith("folder:") ? folderOf(x) === key.slice(7) : x.id === key);
    const moving = block(drop.from).map((x) => x.id);
    if (!moving.length) return;
    if (drop.place === "out") return takeOut(drop.from);
    const target = block(drop.to), targets = target.map((x) => x.id);
    if (!target.length) return;
    if (drop.place !== "into") return arrange(ordering(move(ids, moving, targets, drop.place === "after"), list));
    const into = folderOf(target[0]!), name = into ?? freeName("New folder", names);
    // Only a list that was already arranged by hand needs new positions.
    const changes = list.some((x) => x.sort_order) ? ordering(move(ids, moving, targets, true), list) : new Map<string, Partial<Place>>();
    for (const id of [...targets, ...moving]) changes.set(id, { ...changes.get(id), folder: name });
    arrange(changes);
    if (!into) setOpenName(name);
  }
  /** Out of its folder, to just after it. */
  function takeOut(id: string) {
    const list = flat(), item = list.find((x) => x.id === id);
    if (!item) return;
    const rest = list.filter((x) => x.id !== id && folderOf(x) === folderOf(item)).map((x) => x.id);
    const changes = rest.length && list.some((x) => x.sort_order) ? ordering(move(list.map((x) => x.id), [id], rest, true), list) : new Map<string, Partial<Place>>();
    changes.set(id, { ...changes.get(id), folder: "" });
    arrange(changes);
    if (!rest.length) setOpenName(null);
  }
  function rename(from: string, wanted: string) {
    const name = freeName(wanted, names.filter((n) => n !== from));
    arrange(new Map(flat().filter((x) => folderOf(x) === from).map((x) => [x.id, { folder: name }])));
    setOpenName((open) => open === from ? name : open);
  }
  useDragArrange(dragging, dropped, (key) => { if (!key.startsWith("folder:") && openName === null) hold(key); });
  /** A note opened from a folder returns to it when closed. */
  function openNote(id: string) {
    returnTo.current = openName;
    setOpenName(null);
    setUnlocked(""); setOpenId(id);
  }
  if (loading) return <><h1>Notes</h1><Skeleton lines={5} /></>;
  return <div className={picking ? "notes-page picking" : "notes-page"}>
    <Head title="Notes" onAdd={startNote}>
      <button type="button" className="view-switch" onClick={switchView} aria-label={view === "grid" ? "Show as cards" : "Show as grid"} title={view === "grid" ? "Show as cards" : "Show as grid"}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{view === "grid"
          ? <path d="M4 4h16v6H4zM4 14h16v6H4z" />
          : <path d="M4 4h7v10H4zM13 4h7v6h-7zM13 12h7v8h-7zM4 16h7v4H4z" />}</svg>
      </button>
    </Head>
    {!vaults.length ? <section className="card" style={{ maxWidth: 520, marginTop: 20 }}>
      <h2>Create your first vault</h2>
      <Field id="vault-name" label="Vault name" value={vaultName} onChange={(e) => setVaultName(e.target.value)} />
      <Button primary disabled={busy || !vaultName.trim()} onClick={createVault}>Create vault</Button>
    </section> : <>
      {picking ? <div className="pick-bar" role="toolbar" aria-label="Selected notes">
        <button type="button" onClick={() => setPicked([])}>Cancel</button>
        <strong role="status">{picked.length} <span className="pick-word">selected</span></strong>
        <button type="button" onClick={() => setPicked(entries.flatMap((e) => e.folder === null && !isLocked(e.key) ? [e.key] : []))}>Select all</button>
        <button type="button" aria-label="Move" aria-expanded={choosing} onClick={() => setChoosing((open) => !open)}><Icon name="folderOut" /> <span className="pick-label">Move</span></button>
        <button type="button" aria-label="Delete" className="danger" onClick={() => void removePicked()}><Icon name="trash" /> <span className="pick-label">Delete</span></button>
        {choosing && <div className="move-menu" role="group" aria-label="Move to vault">
          {vaults.filter((v) => v.id !== vaultId).map((v) => <button type="button" key={v.id} onClick={() => void movePicked(v)}>{v.name}</button>)}
          {vaults.length < 2 && <p className="muted">Create another vault first.</p>}
        </div>}
      </div> : <div className="notes-bar">
        <select aria-label="Vault" value={newVault ? "+" : vaultId} onChange={(e) => { setNewVault(e.target.value === "+"); if (e.target.value !== "+") { setVaultId(e.target.value); if (!guest) saveVault(e.target.value); } }}>
          {vaults.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          <option value="+">New vault…</option>
        </select>
        {notes.length > 5 && <Search value={query} onChange={setQuery} />}
      </div>}
      {newVault && !picking && <div>
        <Field id="new-vault" label="Vault name" value={vaultName} onChange={(e) => setVaultName(e.target.value)} />
        <Button disabled={busy || !vaultName.trim()} onClick={createVault}>Create vault</Button>
      </div>}
      {error && <ErrorNote text={error} />}
      <ul className={view === "grid" ? "notes grid" : "notes"} ref={masonry}>
        {entries.map((e) => e.folder === null ? noteCard(e.items[0]!.note)
          : <NoteFolderCard key={e.key} name={e.folder} onOpen={() => { if (!picking) setOpenName(e.folder); }}
              notes={e.items.map(({ note }) => ({ id: note.id, title: note.name.replace(/\.md$/i, ""), tint: tints[note.id] ?? "" }))} />)}
      </ul>
      {notes.length > 0 && !notes.some(x => matches(query, x.name, isLocked(x.id) ? "" : x.content)) && <p className="muted">Nothing matches your search.</p>}
      {opened && !current && <FolderDialog name={opened.folder!} readOnly={guest} onRename={(next) => rename(opened.folder!, next)} onClose={() => setOpenName(null)}>
        <ul className={view === "grid" ? "notes grid" : "notes"} ref={masonry} data-folder-view>{opened.items.map((x) => noteCard(x.note))}</ul>
      </FolderDialog>}
      {current && <NotePopup key={adding ? "new" : current.id} note={current} readOnly={guest} pinned={pins.includes(current.id)} tint={tints[current.id] ?? ""} onTint={(t) => setTint(current.id, t)} published={home.has(current.id)}
        locked={isLocked(current.id)} onLock={() => isLocked(current.id) ? unlockForGood(current.id) : setAsking(current)}
        sealed={isLocked(current.id) && unlocked !== current.id} onUnlock={() => setUnlocked(current.id)}
        onPin={() => togglePin(current.id)} onPublish={(n) => void togglePublish(n)} onDownload={download} onDelete={(n) => void remove(n)}
        save={async (id, content, nextTitle) => {
          if (guest) return;
          const cached = await offlineStore.getNote(id);
          if (!cached) throw new Error("Note is not available in offline storage");
          await saveOfflineNote({ ...cached, name: nextTitle ? `${nextTitle}.md` : cached.name, content, updated_at:new Date().toISOString() });
          setNotes(old => old.map(item => item.id === id ? { ...item, name: nextTitle ? `${nextTitle}.md` : item.name, content, updated_at:new Date().toISOString() } : item));
          void syncNow();
        }}
        create={async (name, text) => {
          if (guest) return (await getApi().createNote(vaultId, name, text)).id;
          const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `local-${Date.now()}`;
          const local = { id, vault_id:vaultId, name:`${name}.md`, content:text, updated_at:new Date().toISOString() };
          await saveOfflineNote(local);
          void syncNow();
          return id;
        }}
        onDraft={(name, text) => { if (!guest) { setTitle(name); setContent(text); } }}
        onImport={importFile}
        onDiscard={() => { setTitle(""); setContent(""); setAdding(false); }}
        onSaved={(saved) => {
          if (adding && !createdId) {
            setCreatedId(saved.id); setTitle(""); setContent("");
            if (!guest) {
              const colors = TINTS.filter((color) => color !== "");
              const tint = colors[Math.floor(Math.random() * colors.length)] ?? "";
              if (tint) setTint(saved.id, tint);
            }
          }
          setNotes((old) => old.some((n) => n.id === saved.id) ? old.map((n) => n.id === saved.id ? saved : n) : [saved, ...old]);
        }}
        onClose={(saved, oldName) => { saveOpenNote(null); setUnlocked(""); setOpenId(""); setAdding(false); setOpenName(returnTo.current); returnTo.current = null; if (!guest && oldName) void home.sync(saved, oldName); }} />}
      {!guest && asking && <PinDialog name={asking.name.replace(/\.md$/i, "")} onDone={(pin) => void pinEntered(pin)} onClose={() => setAsking(null)} />}
      {!notes.length && <Empty title="No notes yet" hint="Write in Markdown or import a .md file." action="Write a note" onAction={startNote} />}
    </>}
  </div>;
}
