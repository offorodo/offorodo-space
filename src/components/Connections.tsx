"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { getApi } from "@/lib/api";
import { Modal } from "./library";
import { Button, Notice, Skeleton } from "./ui";

type Status = { ready: boolean; fields: { name: string; source: "dashboard" | "worker" | null }[] };
const PATH = "/api/v1/infrastructure/credentials";
const LABELS: Record<string, string> = {
  CF_API_TOKEN: "Cloudflare API token", CF_ACCOUNT_ID: "Cloudflare account ID", RENDER_API_KEY: "Render API key",
  RENDER_SERVICE_ID: "Render service ID (optional)", VERCEL_TOKEN: "Vercel token", VERCEL_PROJECT_ID: "Vercel project ID", VERCEL_TEAM_ID: "Vercel team ID (optional)",
};

/** Keys are sent once and never read back. */
export function Connections({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ data: Status }>(PATH).then((r) => setStatus(r.data)).catch((e: Error) => setError(e.message));
  }, []);

  async function save(name: string, value: string) {
    setBusy(name); setError("");
    try {
      const { csrf_token } = await getApi().getSession();
      const r = await apiFetch<{ data: Status }>(PATH, { method: "POST", headers: { "X-CSRF-Token": csrf_token ?? "" }, body: { name, value } });
      setStatus(r.data); setValues((v) => ({ ...v, [name]: "" })); onSaved();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }

  return <Modal title="Connections" onClose={onClose}>
    {error && <Notice>{error}</Notice>}
    {!status && !error && <Skeleton />}
    {status && !status.ready && <Notice>Set SECRETS_KEY on the API Worker to save keys here.</Notice>}
    {status?.fields.map((f) => <form className="key" key={f.name} onSubmit={(e) => { e.preventDefault(); void save(f.name, values[f.name]); }}>
      <label className="field"><span>{LABELS[f.name]}{f.source && ` · saved${f.source === "worker" ? " on the Worker" : ""}`}</span>
        <input className="input" type="password" autoComplete="new-password" spellCheck={false} placeholder={f.source ? "Enter a new value to replace" : "Paste here"} value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
      </label>
      <Button type="submit" disabled={!status.ready || busy === f.name || !values[f.name]?.trim()}>Save</Button>
      {f.source === "dashboard" && <Button onClick={() => { if (window.confirm(`Remove the ${LABELS[f.name]}?`)) void save(f.name, ""); }}>Remove</Button>}
    </form>)}
  </Modal>;
}
