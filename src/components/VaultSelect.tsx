"use client";
import { useCallback, useState } from "react";
import { getApi } from "@/lib/api";
import { offlineStore } from "@/lib/offline/store";
import { Button, Field, Notice } from "./ui";
import { Icon, More } from "./icons";
import "./vault-select.css";
import "./vault-dialog.css";
import { Modal } from "./library";

type Vault = { id: string; name: string };
type Action = "new" | "rename" | "delete";
/** Where vaults live. Notes and Bookmarks each have their own. */
export type VaultStore = {
  create(name: string): Promise<Vault>;
  rename(id: string, name: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Keeps a copy of the list for offline use. */
  keep(list: Vault[]): Promise<void>;
  /** Why this vault cannot be deleted yet, if it cannot. */
  blocked?(id: string): Promise<string | null>;
  deleteNote: string;
  refused: string;
};

export const noteVaults: VaultStore = {
  create: (name) => getApi().createVault(name),
  rename: (id, name) => getApi().renameVault(id, name),
  remove: (id) => getApi().deleteVault(id),
  keep: (list) => offlineStore.putVaults(list),
  // The server cannot see notes that have not synced yet.
  async blocked(id) {
    for (const change of await offlineStore.getOutbox()) {
      if ((await offlineStore.getNote(change.note_id))?.vault_id === id) return "This vault has unsynced notes. Wait for syncing to finish.";
    }
    return null;
  },
  deleteNote: "It must have no notes.",
  refused: "Move or delete the notes in this vault first.",
};

/** The vault picker shared by Notes and Bookmarks, with create, rename and delete. */
export function VaultSelect({ vaults, vaultId, guest, onSelect, onList, store = noteVaults }: {
  vaults: Vault[]; vaultId: string; guest: boolean; onSelect: (id: string) => void; onList: (list: Vault[]) => void; store?: VaultStore;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = vaults.find((v) => v.id === vaultId);
  function open(next: Action) { setName(next === "rename" ? current?.name ?? "" : ""); setError(""); setAction(next); }

  // Stable, so the dialog does not re-attach its Escape key on every keystroke.
  const close = useCallback(() => setAction(null), []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      let list = vaults, next = vaultId;
      if (action === "new") {
        const made = await store.create(name.trim());
        list = [...vaults, made]; next = made.id;
      } else if (action === "rename") {
        await store.rename(vaultId, name.trim());
        list = vaults.map((v) => v.id === vaultId ? { ...v, name: name.trim() } : v);
      } else {
        const why = await store.blocked?.(vaultId);
        if (why) { setError(why); return; }
        await store.remove(vaultId);
        list = vaults.filter((v) => v.id !== vaultId); next = list[0]?.id ?? "";
      }
      if (!guest) await store.keep(list).catch(() => {});
      onList(list); onSelect(next); setAction(null);
    } catch (e) {
      const conflict = (e as { status?: number }).status === 409;
      setError(!conflict ? "That did not work. Check your connection and try again."
        : action === "delete" ? store.refused : "A vault with that name already exists.");
    } finally { setBusy(false); }
  }

  return <>
    <div className="vault-picker">
      <select aria-label="Vault" value={vaultId} onChange={(e) => onSelect(e.target.value)}>
        {vaults.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
      </select>
      <More>
        <button type="button" onClick={() => open("new")}><Icon name="plus" />New vault</button>
        {!guest && current && <button type="button" onClick={() => open("rename")}><Icon name="edit" />Rename vault</button>}
        {!guest && current && vaults.length > 1 && <button type="button" className="danger" onClick={() => open("delete")}><Icon name="trash" />Delete vault</button>}
      </More>
    </div>
    {action && <Modal title={action === "new" ? "New vault" : action === "rename" ? "Rename vault" : "Delete vault"} className="vault-dialog" onClose={close}>
      <form onSubmit={submit}>
        <p className="vault-hint">{action === "new" ? "A separate space to keep things apart."
          : action === "rename" ? "Choose a new name for this vault."
          : `Delete “${current?.name}”? ${store.deleteNote}`}</p>
        {error && <Notice>{error}</Notice>}
        {action !== "delete" && <Field id="vault-dialog-name" label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus autoComplete="off" enterKeyHint="done" placeholder="e.g. Personal, Work, Ideas" />}
        <div className="dialog-actions">
          <Button type="button" onClick={close}>Cancel</Button>
          <Button primary type="submit" className={action === "delete" ? "destructive" : ""} disabled={busy || (action !== "delete" && !name.trim())}>{action === "new" ? "Create vault" : action === "rename" ? "Save name" : "Delete vault"}</Button>
        </div>
      </form>
    </Modal>}
  </>;
}
