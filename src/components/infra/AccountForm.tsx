"use client";
import { useState } from "react";
import type { Account, Provider } from "@/lib/infra/inventory";
import { Modal } from "../library";
import { Button, Notice } from "../ui";

export type AccountInput = { provider: string; label: string; values?: Record<string, string> };

/** Keys are sent once and never read back. When editing, leaving every key blank keeps the saved ones. */
export function AccountForm({ providers, account, initial, onSave, onClose }: {
  providers: Provider[]; account?: Account; initial?: string; onSave: (input: AccountInput) => Promise<void>; onClose: () => void;
}) {
  const [id, setId] = useState(account?.provider ?? initial ?? providers[0]?.id ?? "");
  const [label, setLabel] = useState(account?.label ?? "");
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const provider = providers.find((p) => p.id === id);
  const replacing = !account || Object.values(values).some((v) => v.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { await onSave({ provider: id, label, ...(replacing ? { values } : {}) }); onClose(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return <Modal title={account ? "Edit account" : "Connect account"} onClose={onClose}>
    {error && <Notice>{error}</Notice>}
    <form onSubmit={submit}>
      {!account && <label className="field"><span>Provider</span>
        <select value={id} onChange={(e) => { setId(e.target.value); setValues({}); }}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </label>}
      <label className="field"><span>Account name</span>
        <input className="input" required maxLength={60} placeholder="Personal, or a client’s name" value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      <p className="muted cc-help">{account ? "Leave the keys blank to keep the saved ones. To replace them, fill in every required key." : provider?.help}</p>
      {provider?.fields.map((f) => <label className="field" key={f.name}><span>{f.label}{!f.required && " (optional)"}</span>
        <input className="input" type={f.secret ? "password" : "text"} autoComplete={f.secret ? "new-password" : "off"} spellCheck={false}
          required={f.required && replacing} value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
      </label>)}
      <div className="dialog-actions"><Button onClick={onClose}>Cancel</Button><Button primary type="submit" disabled={busy}>{busy ? "Saving…" : account ? "Save account" : "Connect account"}</Button></div>
    </form>
  </Modal>;
}
