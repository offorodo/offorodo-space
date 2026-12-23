"use client";
import { useState } from "react";
import { getApi } from "@/lib/api";
import { parseBackup, planRestore, readLibrary, runRestore, truncated, type RestorePlan } from "@/lib/backup";
import { Button, Notice } from "../ui";
import { toast } from "../toast";

export function BackupTools() {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [pending, setPending] = useState<{ name: string; plan: RestorePlan } | null>(null);
  const [done, setDone] = useState(0);
  const [report, setReport] = useState<{ added: number; failed: string[] } | null>(null);

  async function download() {
    setBusy("download"); setError(""); setWarning("");
    try {
      const api = getApi();
      const [library, homepage] = await Promise.all([readLibrary(api), api.getHomepageConfig()]);
      const data = { exported_at: new Date().toISOString(), homepage, ...library };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      Object.assign(document.createElement("a"), { href: url, download: `offorodo-backup-${data.exported_at.slice(0, 10)}.json` }).click();
      URL.revokeObjectURL(url);
      const cut = truncated(library);
      if (cut.length) setWarning(`This backup may be incomplete. The API limit was reached for ${cut.join(", ")}.`);
      toast("Backup downloaded");
    } catch { setError("Could not make the backup. Nothing was downloaded."); }
    finally { setBusy(""); }
  }

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setBusy("read"); setError(""); setReport(null); setPending(null);
    try {
      const backup = parseBackup(await file.text());
      setPending({ name: file.name, plan: planRestore(backup, await readLibrary(getApi())) });
    } catch (e) { setError(e instanceof Error ? e.message : "Could not read this file."); }
    finally { setBusy(""); }
  }

  async function restore() {
    if (!pending) return;
    setBusy("restore"); setError(""); setDone(0);
    try {
      setReport(await runRestore(getApi(), pending.plan, setDone));
      setPending(null);
    } catch { setError("The restore stopped early. Sign in again and choose the file again; items already added are skipped."); }
    finally { setBusy(""); }
  }

  const count = pending?.plan.count;
  const parts = count ? Object.entries(count).filter(([, n]) => n) : [];
  const total = parts.reduce((sum, [, n]) => sum + n, 0);
  // A collection that already exists can still be missing some of its items.
  const relink = pending?.plan.collections.some((c) => c.existing && c.source.items.length > c.existing.items.length);
  return <>
    {error && <Notice>{error}</Notice>}
    {warning && <Notice>{warning}</Notice>}
    <section className="sec">
      <h2>Download a backup</h2>
      <p className="muted">Projects, bookmarks, collections, notes and homepage settings in one JSON file. Trash is not included.</p>
      <div className="quick after"><Button primary disabled={Boolean(busy)} onClick={() => void download()}>{busy === "download" ? "Preparing…" : "Download backup"}</Button></div>
    </section>
    <section className="sec">
      <h2>Restore from a backup</h2>
      <p className="muted">Adds items that are missing. Nothing is overwritten or deleted, restored items are private, and homepage settings are left as they are.</p>
      <label className="field after"><span>Backup file</span><input type="file" accept=".json,application/json" disabled={Boolean(busy)} onChange={(e) => void choose(e.target)} /></label>
      {busy === "read" && <p className="muted" role="status">Comparing with your library…</p>}
      {pending && <div className="plan">
        <p><strong>{pending.name}</strong></p>
        <p>{total ? `Will add ${parts.map(([k, n]) => `${n} ${n === 1 ? k.slice(0, -1) : k}`).join(", ")}.` : relink ? "Will reconnect items to your collections." : "Everything in this file is already in your library."}</p>
        {busy === "restore" && <progress max={total || 1} value={done} />}
        <div className="quick after">
          <Button primary disabled={Boolean(busy) || (!total && !relink)} onClick={() => void restore()}>{busy === "restore" ? "Restoring…" : "Restore"}</Button>
          <Button disabled={Boolean(busy)} onClick={() => setPending(null)}>Cancel</Button>
        </div>
      </div>}
      {report && <div className="plan" role="status">
        <p><strong>Added {report.added} item{report.added === 1 ? "" : "s"}.</strong>{report.failed.length > 0 && ` ${report.failed.length} could not be restored:`}</p>
        {report.failed.map((f, i) => <p className="muted" key={i}>{f}</p>)}
      </div>}
    </section>
  </>;
}
