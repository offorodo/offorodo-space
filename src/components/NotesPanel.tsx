"use client";
import { useEffect, useState } from "react";
import { getApi } from "@/lib/api";
import { Button, Field, Notice, Skeleton } from "./ui";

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

  async function loadVaults() {
    const items = await getApi().getVaults();
    setVaults(items);
    if (items.length && !items.some((v) => v.id === vaultId)) setVaultId(items[0].id);
  }
  useEffect(() => {
    getApi().getVaults().then((items) => {
      setVaults(items);
      if (items.length) setVaultId(items[0].id);
    }).catch(() => setError("Could not load your vaults. Refresh and try again."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (!vaultId) { setNotes([]); return; }
    const controller = new AbortController();
    getApi().getNotes(vaultId, controller.signal).then(setNotes)
      .catch(() => { if (!controller.signal.aborted) setError("Could not load notes."); });
    return () => controller.abort();
  }, [vaultId]);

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
      setTitle(""); setContent("");
      setNotes(await getApi().getNotes(vaultId));
    } catch { setError("Could not save the note. Try a shorter title or check for a duplicate."); }
    finally { setBusy(false); }
  }

  if (loading) return <><h1>Notes</h1><Skeleton lines={5} /></>;
  return <div>
    <h1>Notes</h1>
    <p className="muted">Simple private notes stored in your Offorodo Space vault.</p>
    {error && <div role="alert"><Notice>{error}</Notice></div>}
    {!vaults.length ? <section className="card" style={{ maxWidth: 520, marginTop: 20 }}>
      <h2>Create your first vault</h2>
      <Field id="vault-name" label="Vault name" value={vaultName} onChange={(e) => setVaultName(e.target.value)} />
      <Button primary disabled={busy || !vaultName.trim()} onClick={createVault}>Create vault</Button>
    </section> : <>
      <div style={{ margin: "18px 0" }}>
        <label htmlFor="vault-select" className="muted">Vault</label>
        <select id="vault-select" value={vaultId} onChange={(e) => setVaultId(e.target.value)} style={{ display: "block", padding: 10, marginTop: 6, minWidth: 220 }}>
          {vaults.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </div>
      <form className="card" onSubmit={saveNote} style={{ maxWidth: 760, marginBottom: 24 }}>
        <h2>New note</h2>
        <Field id="note-title" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <label htmlFor="note-content" className="muted" style={{ display: "block", margin: "14px 0 6px" }}>Content</label>
        <textarea id="note-content" value={content} onChange={(e) => setContent(e.target.value)} rows={7} placeholder="Write something…" style={{ width: "100%", padding: 12, borderRadius: 8, border: "1px solid var(--border, #ccc)", font: "inherit" }} />
        <div style={{ marginTop: 12 }}><Button primary type="submit" disabled={busy || !title.trim()}>{busy ? "Saving…" : "Save note"}</Button></div>
      </form>
      <section className="card" style={{ maxWidth: 900 }}>
        <h2>Your notes</h2>
        {!notes.length ? <p className="muted">No notes yet. Create your first note above.</p> : notes.map((note) => <article key={note.id} style={{ padding: "16px 0", borderTop: "1px solid var(--border, #ddd)" }}>
          <h3>{note.name.replace(/\.md$/i, "")}</h3>
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{note.content}</p>
          <small className="muted">Updated {new Date(note.updated_at).toLocaleString()}</small>
        </article>)}
      </section>
    </>}
  </div>;
}
