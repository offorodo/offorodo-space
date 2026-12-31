"use client";
import { useEffect, useState } from "react";
import { NotePopup } from "./NotePopup";
import "./note-tints.css";
import { IconButton } from "./icons";
import { excerpt } from "@/lib/format";
import { getApi } from "@/lib/api";
import { Button, Field, Notice, Skeleton, Empty } from "./ui";
import { Head, Modal, Search, matches, ErrorNote, CopyButton, useHomepageNotes } from "./library";
import { useCreate } from "./Shortcuts";
import { MAX_BODY, plainText } from "@/lib/homeNotes";

type Vault = { id: string; name: string };
type Note = { id: string; name: string; content: string; updated_at: string };

export function NotesPanel() {
  const [vaults, setVaults] = useState<Vault[]>([]);
  const [vaultId, setVaultId] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [vaultName, setVaultName] = useState("Personal");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState("");
  const [adding, setAdding] = useState(false);
  const home = useHomepageNotes(setError);
  // Pins and the unsaved new note stay in this browser; the API has no field for them.
  const [pins, setPins] = useState<string[]>([]);
  // Colours stay in this browser, like pins; the API has no field for them.
  const [tints, setTints] = useState<Record<string, string>>({});
  useEffect(() => {
    try { setTints(JSON.parse(localStorage.getItem("notes:tints") ?? "{}") as Record<string, string>); } catch { /* storage blocked */ }
  }, []);
  function setTint(id: string, tint: string) {
    const next = { ...tints, [id]: tint };
    setTints(next);
    try { localStorage.setItem("notes:tints", JSON.stringify(next)); } catch { /* storage blocked */ }
  }
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      setPins(JSON.parse(localStorage.getItem("notes:pins") ?? "[]") as string[]);
      const draft = JSON.parse(localStorage.getItem("notes:draft") ?? "null") as { title: string; content: string } | null;
      if (draft) { setTitle(draft.title); setContent(draft.content); }
    } catch { /* storage blocked */ }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      if (title || content) localStorage.setItem("notes:draft", JSON.stringify({ title, content }));
      else localStorage.removeItem("notes:draft");
    } catch { /* storage blocked */ }
  }, [restored, title, content]);
  function togglePin(id: string) {
    const next = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id];
    setPins(next);
    try { localStorage.setItem("notes:pins", JSON.stringify(next)); } catch { /* storage blocked */ }
  }

  useEffect(() => {
    getApi().getVaults().then((items) => {
      setVaults(items);
      if (items.length) setVaultId(items[0].id);
    }).catch(() => setError("Could not load your vaults. Refresh and try again."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    setOpenId(""); setError("");
    if (!vaultId) { setNotes([]); return; }
    const controller = new AbortController();
    getApi().getNotes(vaultId, controller.signal).then(setNotes)
      .catch(() => { if (!controller.signal.aborted) setError("Could not load notes."); });
    return () => controller.abort();
  }, [vaultId]);

  const open = notes.find((n) => n.id === openId);
  async function remove(note: Note) {
    if (!window.confirm(`Delete “${note.name.replace(/\.md$/i, "")}”?`)) return;
    setError("");
    try {
      await getApi().deleteNote(note.id);
      setNotes((old) => old.filter((n) => n.id !== note.id));
      if (openId === note.id) setOpenId("");
      void home.unpublish(note.id);
    } catch { setError("Could not delete this note."); }
  }
  async function togglePublish(note: Note) {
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
    setTitle(file.name.replace(/\.md$/i, "")); setContent(await file.text());
  }
  async function createVault() {
    setBusy(true); setError("");
    try {
      const vault = await getApi().createVault(vaultName.trim());
      setVaults((old) => [...old, vault]); setVaultId(vault.id);
    } catch { setError("Could not create the vault. Check the name and try again."); }
    finally { setBusy(false); }
  }
  async function saveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!vaultId || !title.trim()) return;
    setBusy(true); setError("");
    try {
      await getApi().createNote(vaultId, title.trim(), content);
      setTitle(""); setContent(""); setAdding(false);
      setNotes(await getApi().getNotes(vaultId));
    } catch { setError("Could not save the note. Try a shorter title or check for a duplicate."); }
    finally { setBusy(false); }
  }

  useCreate("note", () => setAdding(true), !loading && vaults.length > 0);
  if (loading) return <><h1>Notes</h1><Skeleton lines={5} /></>;
  return <div>
    <Head title="Notes" onAdd={() => setAdding(true)} />
    {error && <ErrorNote text={error} />}
    {notes.length > 5 && <Search value={query} onChange={setQuery} />}
    {!vaults.length ? <section className="card" style={{ maxWidth: 520, marginTop: 20 }}>
      <h2>Create your first vault</h2>
      <Field id="vault-name" label="Vault name" value={vaultName} onChange={(e) => setVaultName(e.target.value)} />
      <Button primary disabled={busy || !vaultName.trim()} onClick={createVault}>Create vault</Button>
    </section> : <>
      <div className="vaults">
        <label htmlFor="vault-select" className="muted">Vault</label>
        <select id="vault-select" value={vaultId} onChange={(e) => setVaultId(e.target.value)}>
          {vaults.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </div>
      <details><summary>New vault</summary>
        <Field id="new-vault" label="Vault name" value={vaultName} onChange={(e) => setVaultName(e.target.value)} />
        <Button disabled={busy || !vaultName.trim()} onClick={createVault}>Create vault</Button>
      </details>
      <ul className="notes">
        {notes.filter(x => matches(query, x.name, x.content)).sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id))).map(note => <li className="note-card" data-tint={tints[note.id] ?? ""} key={note.id}>
          <button type="button" className="note-main" onClick={() => setOpenId(note.id)}>
            <strong>{note.name.replace(/\.md$/i, "")}</strong>
            <span className="note-text">{excerpt(note.content) || "Empty note"}</span>
            <small className="note-date">{new Date(note.updated_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}{home.has(note.id) && " · On homepage"}</small>
          </button>
          <div className="note-foot">
            <span className="note-actions">
              <IconButton icon="pin" label={pins.includes(note.id) ? "Unpin" : "Pin to top"} aria-pressed={pins.includes(note.id)} onClick={() => togglePin(note.id)} />
              <IconButton icon={home.has(note.id) ? "homeOff" : "home"} label={home.has(note.id) ? "Remove from homepage" : "Publish to homepage"} aria-pressed={home.has(note.id)} disabled={home.busy} onClick={() => void togglePublish(note)} />
              <CopyButton text={note.content} label="Copy text" icon="copy" />
              <IconButton icon="edit" label="Edit" onClick={() => setOpenId(note.id)} />
              <IconButton icon="download" label="Export .md" onClick={() => download(note)} />
              <IconButton icon="trash" label="Delete" className="danger" onClick={() => void remove(note)} />
            </span>
          </div>
        </li>)}
      </ul>
      {notes.length > 0 && !notes.some(x => matches(query, x.name, x.content)) && <p className="muted">Nothing matches your search.</p>}
      {open && <NotePopup key={open.id} note={open} pinned={pins.includes(open.id)} tint={tints[open.id] ?? ""} onTint={(t) => setTint(open.id, t)} published={home.has(open.id)}
        onPin={() => togglePin(open.id)} onPublish={(n) => void togglePublish(n)} onDownload={download} onDelete={(n) => void remove(n)}
        save={(id, content, title) => getApi().updateNote(id, content, title)}
        onSaved={(saved) => setNotes((old) => old.map((n) => n.id === saved.id ? saved : n))}
        onClose={(saved, oldName) => { setOpenId(""); if (oldName) void home.sync(saved, oldName); }} />}
      {!notes.length && <Empty title="No notes yet" hint="Write in Markdown or import a .md file." action="Write a note" onAction={() => setAdding(true)} />}
      {adding && <Modal title="New note" onClose={() => setAdding(false)}>
            <form onSubmit={saveNote}>{error && <Notice>{error}</Notice>}
        <label className="field"><span>Import a .md file (optional)</span><input type="file" accept=".md,text/markdown" onChange={(e) => importFile(e.target)} /></label>
        <Field id="note-title" label="Title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} required />
        <label htmlFor="note-content" className="muted" style={{ display: "block", margin: "14px 0 6px" }}>Content</label>
        <textarea id="note-content" value={content} onChange={(e) => setContent(e.target.value)} rows={7} placeholder="Write something…" className="input" />
        <div style={{ marginTop: 12 }}><Button primary type="submit" disabled={busy || !title.trim()}>{busy ? "Saving…" : "Save note"}</Button></div>
      </form>
      </Modal>}
    </>}
  </div>;
}
