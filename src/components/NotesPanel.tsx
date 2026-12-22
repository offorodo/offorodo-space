"use client";
import { useEffect, useState } from "react";
import { Markdown } from "./Markdown";
import { getApi } from "@/lib/api";
import { Button, Field, Notice, Skeleton } from "./ui";
import { Head, Modal, Row, Search, matches, ErrorNote, CopyButton } from "./library";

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
        {open && <article>
          <h3>{open.name.replace(/\.md$/i, "")}</h3>
          <div style={{ overflowWrap: "anywhere" }}><Markdown source={open.content} /></div>
          <Button onClick={() => download(open)}>Export .md</Button> <Button onClick={() => setOpenId("")}>Close</Button>
        </article>}
      <ul className="list">
        {notes.filter(x => matches(query, x.name, x.content)).map(note => <Row key={note.id} title={note.name.replace(/\.md$/i, "")} sub={new Date(note.updated_at).toLocaleDateString()} onOpen={() => setOpenId(note.id)}>
          <CopyButton text={note.content} label="Copy text" />
          <button onClick={() => download(note)}>Export</button>
        </Row>)}
      </ul>
      {!notes.length && <p className="muted">No notes yet. Press + to add one.</p>}
      {adding && <Modal title="New note" onClose={() => setAdding(false)}>
            <form onSubmit={saveNote}>{error && <Notice>{error}</Notice>}
        <label className="muted">Import .md <input type="file" accept=".md,text/markdown" onChange={(e) => importFile(e.target)} /></label>
        <Field id="note-title" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <label htmlFor="note-content" className="muted" style={{ display: "block", margin: "14px 0 6px" }}>Content</label>
        <textarea id="note-content" value={content} onChange={(e) => setContent(e.target.value)} rows={7} placeholder="Write something…" className="input" />
        <div style={{ marginTop: 12 }}><Button primary type="submit" disabled={busy || !title.trim()}>{busy ? "Saving…" : "Save note"}</Button></div>
      </form>
      </Modal>}
    </>}
  </div>;
}
