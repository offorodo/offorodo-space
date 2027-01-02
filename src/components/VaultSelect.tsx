"use client";
import { useState } from "react";
import { getApi } from "@/lib/api";
import { offlineStore } from "@/lib/offline/store";
import { Button, Field, Notice } from "./ui";
import { Modal } from "./library";

type Vault = { id: string; name: string };
type Action = "new" | "rename" | "delete";

/** The vault picker shared by Notes and Bookmarks, with create, rename and delete. */
export function VaultSelect({ vaults, vaultId, guest, onSelect, onList }: {
  vaults: Vault[]; vaultId: string; guest: boolean; onSelect: (id: string) => void; onList: (list: Vault[]) => void;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = vaults.find((v) => v.id === vaultId);
  function open(next: Action) { setName(next === "rename" ? current?.name ?? "" : ""); setError(""); setAction(next); }

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      let list = vaults, next = vaultId;
      if (action === "new") {
        const made = await getApi().createVault(name.trim());
        list = [...vaults, made]; next = made.id;
      } else if (action === "rename") {
        await getApi().renameVault(vaultId, name.trim());
        list = vaults.map((v) => v.id === vaultId ? { ...v, name: name.trim() } : v);
      } else {
        // The server cannot see notes that have not synced yet.
        for (const change of await offlineStore.getOutbox()) {
          if ((await offlineStore.getNote(change.note_id))?.vault_id === vaultId) { setError("This vault has unsynced notes. Wait for syncing to finish."); return; }
        }
        await getApi().deleteVault(vaultId);
        list = vaults.filter((v) => v.id !== vaultId); next = list[0]?.id ?? "";
      }
      if (!guest) await offlineStore.putVaults(list).catch(() => {});
      onList(list); onSelect(next); setAction(null);
    } catch (e) {
      const conflict = (e as { status?: number }).status === 409;
      setError(!conflict ? "That did not work. Check your connection and try again."
        : action === "delete" ? "Move or delete the notes in this vault first." : "A vault with that name already exists.");
    } finally { setBusy(false); }
  }

  return <>
    <select className="vault-select" aria-label="Vault" value={vaultId} onChange={(e) => {
      const value = e.target.value;
      if (value.startsWith("+")) open(value.slice(1) as Action); else onSelect(value);
    }}>
      {vaults.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
      <option value="+new">New vault…</option>
      {!guest && current && <option value="+rename">Rename vault…</option>}
      {!guest && current && vaults.length > 1 && <option value="+delete">Delete vault…</option>}
    </select>
    {action && <Modal title={action === "new" ? "New vault" : action === "rename" ? "Rename vault" : "Delete vault"} onClose={() => setAction(null)}>
      <form onSubmit={submit}>
        {error && <Notice>{error}</Notice>}
        {action === "delete"
          ? <p>Delete “{current?.name}”? It must have no notes. Its bookmarks move to your oldest remaining vault.</p>
          : <Field id="vault-dialog-name" label="Vault name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus />}
        <div className="dialog-actions"><Button primary type="submit" disabled={busy || (action !== "delete" && !name.trim())}>{action === "new" ? "Create vault" : action === "rename" ? "Save name" : "Delete vault"}</Button></div>
      </form>
    </Modal>}
  </>;
}
