"use client";
import { NavSettings } from "./NavSettings";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, getApi, type ActiveSession, type Activity, type ApiStatus, type Session } from "@/lib/api";
import { describeActivity, fmtWhen } from "@/lib/format";
import { toggleTheme } from "@/lib/theme";
import { Button, Field, Notice, Skeleton } from "./ui";
import { toast } from "./toast";
import { GuestPasses } from "./GuestPasses";
import { Fold } from "./Fold";
import "./settings.css";

function RecoveryCodes({ onChange }: { onChange: () => void }) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { getApi().getRecoveryStatus().then((s) => setRemaining(s.remaining)).catch(() => {}); }, []);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (remaining && !window.confirm("Your old codes will stop working. Make new ones?")) return;
    setBusy(true);
    try {
      const made = await getApi().createRecoveryCodes(password);
      setCodes(made); setRemaining(made.length); setPassword(""); onChange();
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not make recovery codes."); }
    finally { setBusy(false); }
  }

  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([`Offorodo Space recovery codes. Each works once.\\n\\n${codes!.join("\\n")}\\n`], { type: "text/plain" }));
    link.download = "offorodo-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return <Fold title="Recovery codes" hint="Reset a forgotten password">
    <p className="muted">These reset your password if you forget it. {remaining === null ? "" : remaining ? `${remaining} unused.` : "You have none yet."}</p>
    {codes ? <>
      <p><strong>Save these now. They are not shown again.</strong></p>
      <pre>{codes.join("\\n")}</pre>
      <div className="quick"><Button primary onClick={download}>Download</Button><Button onClick={() => void navigator.clipboard.writeText(codes.join("\\n")).then(() => toast("Codes copied"))}>Copy</Button><Button onClick={() => setCodes(null)}>I have saved them</Button></div>
    </> : <form onSubmit={create} className="narrow">
      <Field id="recovery-password" label="Current password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <Notice>{error}</Notice>}
      <Button primary type="submit" disabled={busy}>{busy ? "Making…" : "Make new codes"}</Button>
    </form>}
  </Fold>;
}


type KoofrSummary = { account: string | null; connected: boolean; quota: { used: number | null; available: number | null; total: number | null } | null; library: { koofr: { files: number; bytes: number }; blob: { files: number; bytes: number } }; checked_at: string };
const bytes = (n: number) => n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB";
function KoofrStorage() {
  const [summary, setSummary] = useState<KoofrSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/library/storage", { cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 503 ? "Storage API is not available." : "Could not check Koofr.");
      setSummary((await response.json()).data);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not check Koofr."); }
    finally { setBusy(false); }
  };
  useEffect(() => { void load(); }, []);
  return <section className="sec">
    <h2>Koofr storage</h2>
    {!summary && !error ? <Skeleton lines={2} /> : null}
    {error && <><Notice>{error}</Notice><Button onClick={() => void load()} disabled={busy}>Try again</Button></>}
    {summary && <>
      <p><strong>{summary.connected ? "Connected" : "Disconnected"}</strong>{summary.account ? ` · ${summary.account}` : ""}</p>
      <p className="muted">Library files stored in Koofr: {summary.library.koofr.files} · {bytes(summary.library.koofr.bytes)}</p>
      <p className="muted">Library files stored in Vercel Blob: {summary.library.blob.files} · {bytes(summary.library.blob.bytes)}</p>
      {summary.quota ? <p>Koofr account usage: {summary.quota.used === null ? "—" : bytes(summary.quota.used)} used · {summary.quota.available === null ? "—" : bytes(summary.quota.available)} available{summary.quota.total === null ? "" : ` · ${bytes(summary.quota.total)} total`}</p> : <p className="muted">Koofr does not expose quota figures through the available WebDAV properties.</p>}
      <p className="muted">Checked {fmtWhen(summary.checked_at)}</p>
      <Button onClick={() => void load()} disabled={busy}>{busy ? "Checking…" : "Test connection"}</Button>
    </>}
  </section>;
}


type BackupRun = { id: number; status: string; conclusion: string | null; created_at: string; updated_at: string; html_url: string; event: string };
type BackupArchive = { tier: string; name: string; size: number; modified_at: string | null; destination: string };
function BackupControls() {
  const [runs, setRuns] = useState<BackupRun[] | null>(null);
  const [restores, setRestores] = useState<BackupRun[]>([]);
  const [archives, setArchives] = useState<BackupArchive[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = async () => {
    try {
      const response = await fetch("/api/v1/backups", { cache: "no-store" });
      if (!response.ok) throw new Error("Backup history is unavailable. Check the server-side GitHub Actions connection.");
      const data = (await response.json()).data;
      setRuns(data.runs ?? []); setRestores(data.restores ?? []); setArchives(data.archives ?? []); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load backup history."); }
  };
  useEffect(() => { void load(); }, []);
  const csrf = async () => {
    const response = await fetch("/api/v1/auth/session", { cache: "no-store" });
    if (!response.ok) throw new Error("Your session expired. Sign in again.");
    const data = await response.json();
    if (!data.data?.csrf_token) throw new Error("Could not validate this request.");
    return data.data.csrf_token as string;
  };
  const run = async () => {
    if (!window.confirm("Start a full D1, Blob and Koofr Library backup now?")) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/backups/run", { method: "POST", headers: { "X-CSRF-Token": await csrf() } });
      if (!response.ok) throw new Error("Could not queue the backup. Check the GitHub Actions connection.");
      toast("Backup queued. Refresh history to see its progress."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not start backup."); }
    finally { setBusy(false); }
  };
  const restore = async (archive: BackupArchive) => {
    const confirmation = window.prompt(
      "This restores the selected snapshot's files under new unique paths in live Blob and Koofr storage (existing objects are not overwritten) and creates a NEW D1 database. Production D1 will not be overwritten and no deployment will occur. Type RESTORE TO NEW DATABASE to continue."
    );
    if (confirmation !== "RESTORE TO NEW DATABASE") return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/backups/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": await csrf() },
        body: JSON.stringify({ tier: archive.tier, archive: archive.name, confirmation }),
      });
      if (!response.ok) throw new Error("Could not queue recovery. Check the GitHub Actions connection and repository secrets.");
      toast("Recovery queued. Production will not be overwritten."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not start recovery."); }
    finally { setBusy(false); }
  };
  const status = (r: BackupRun) => r.status === "completed" ? r.conclusion ?? "completed" : r.status;
  return <section className="sec">
    <h2>Backups to Koofr</h2>
    <p className="muted">Daily backups, with weekly and monthly snapshots. Retention: 7 daily, 4 weekly and 6 monthly.</p>
    <div className="quick"><Button primary onClick={() => void run()} disabled={busy}>{busy ? "Working…" : "Back up now"}</Button><Button onClick={() => void load()} disabled={busy}>Refresh history</Button></div>
    {error && <Notice>{error}</Notice>}
    {!runs && !error ? <Skeleton lines={2} /> : null}
    {archives.length > 0 && <>
      <p className="muted">Available Koofr snapshots</p>
      {archives.map((a) => <div className="row" key={a.tier + a.name}>
        <span>{a.tier} · {a.name}<br /><small className="muted">{a.destination} · {bytes(a.size)} · {a.modified_at ? fmtWhen(new Date(a.modified_at).toISOString()) : "Date unavailable"}</small></span>
        <Button onClick={() => void restore(a)} disabled={busy}>Restore</Button>
      </div>)}
    </>}
    {runs && !runs.length ? <p className="muted">No backup runs found yet.</p> : null}
    {runs?.map((r) => <div className="row" key={r.id}>
      <span>{new Date(r.created_at).toLocaleString()}<br /><small className="muted">{r.event} · {status(r)}</small></span>
      <a href={r.html_url} target="_blank" rel="noreferrer">Details</a>
    </div>)}
    {restores.length > 0 && <>
      <p className="muted">Recovery activity</p>
      {restores.map((r) => <div className="row" key={r.id}>
        <span>{new Date(r.created_at).toLocaleString()}<br /><small className="muted">{status(r)}</small></span>
        <a href={r.html_url} target="_blank" rel="noreferrer">Details</a>
      </div>)}
    </>}
  </section>;
}

export function SettingsPanel() {
  const [data, setData] = useState<[Session, ApiStatus] | null>(null);
  const [sessions, setSessions] = useState<ActiveSession[] | null>(null);
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [sessionsError, setSessionsError] = useState("");
  const [activityError, setActivityError] = useState("");
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A new password cancels every temporary one, so the list is loaded again.
  const [passwordChanges, setPasswordChanges] = useState(0);

  const why = (e: unknown, what: string) => {
    if (e instanceof ApiError && e.kind === "unauthorized") return "Your session has expired. Sign in again.";
    if (e instanceof ApiError && e.kind === "not_implemented") return `Could not load ${what}: the deployed API is out of date and needs redeploying.`;
    return `Could not load ${what}. ${e instanceof ApiError ? e.message : "Try again."}`;
  };
  // The two requests are independent, so one failing never hides the other.
  async function loadSessions() {
    try { setSessions(await getApi().getSessions()); setSessionsError(""); }
    catch (e) { setSessionsError(why(e, "your sessions")); }
  }
  async function loadActivity() {
    try { setActivity(await getApi().getActivity()); setActivityError(""); }
    catch (e) { setActivityError(why(e, "the activity log")); }
  }
  useEffect(() => {
    Promise.all([getApi().getSession(), getApi().getStatus()]).then(setData).catch(() => setFailed(true));
    void loadSessions();
    void loadActivity();
  }, []);
  const loadSecurity = () => Promise.all([loadSessions(), loadActivity()]);

  async function change(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (next !== again) { setError("The new passwords do not match."); return; }
    setBusy(true);
    try {
      await getApi().changePassword(current, next);
      setCurrent(""); setNext(""); setAgain("");
      toast("Password changed. Other sessions and temporary passwords were cancelled.");
      setPasswordChanges((n) => n + 1);
      await loadSecurity();
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not change the password."); }
    finally { setBusy(false); }
  }

  async function revoke(id: string) {
    if (!window.confirm("Sign out this session?")) return;
    try { await getApi().revokeSession(id); toast("Session signed out"); await loadSecurity(); }
    catch { setError("Could not sign out that session."); }
  }

  async function revokeOthers() {
    if (!window.confirm("Sign out every other session?")) return;
    setError("");
    try {
      for (const s of sessions ?? []) if (!s.current) await getApi().revokeSession(s.id);
      toast("Other sessions signed out");
    } catch { setError("Not every session could be signed out. Try again."); }
    await loadSecurity();
  }

  return <div className="settings"><h1>Settings</h1>
    <p className="muted">Your account, storage and security. Other maintenance tools are under <Link href="/admin">Admin</Link>.</p>
    <div className="set-grid"><div className="set-col">
    <h3 className="set-group">General</h3>
    <section className="sec">
      <h2>Account</h2>
      {failed ? <Notice>Could not load account details. Refresh to try again.</Notice> : !data ? <Skeleton /> : <>
        <p>Signed in as <strong>{data[0].user.username}</strong> ({data[0].user.role})</p>
        <p className="muted">API {data[1].api}, database {data[1].database}</p>
      </>}
      <div className="quick"><Button onClick={toggleTheme}>Switch theme</Button><Button onClick={() => window.dispatchEvent(new Event("compact-mode"))}>Use compact mode</Button></div>
    </section>
    <NavSettings />
    <h3 className="set-group">Storage</h3>
    <KoofrStorage />
    <BackupControls />
    <h3 className="set-group">Security</h3>
    {error && <Notice>{error}</Notice>}
    <Fold title="Change password" hint="Update your sign-in password">
      <form onSubmit={change} className="narrow">
        <Field id="current-password" label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Field id="new-password" label="New password (14 characters or more)" type="password" autoComplete="new-password" required minLength={14} value={next} onChange={(e) => setNext(e.target.value)} />
        <Field id="repeat-password" label="Repeat new password" type="password" autoComplete="new-password" required minLength={14} value={again} onChange={(e) => setAgain(e.target.value)} />
        <Button primary type="submit" disabled={busy}>{busy ? "Saving…" : "Change password"}</Button>
      </form>
    </Fold>
    <GuestPasses key={passwordChanges} onChange={() => void loadActivity()} />
    <RecoveryCodes onChange={() => void loadActivity()} />
    </div><div className="set-col">
    <h3 className="set-group">Sessions and history</h3>
    <Fold title="Active sessions" hint={sessions ? `${sessions.length} signed in` : "Where you are signed in"}>
      {sessions?.some((s) => !s.current) && <div className="quick"><Button onClick={() => void revokeOthers()}>Sign out all others</Button></div>}
      {sessionsError ? <><Notice>{sessionsError}</Notice><Button onClick={() => void loadSessions()}>Try again</Button></>
        : !sessions ? <Skeleton /> : !sessions.length && <p className="muted">No active sessions found.</p>}
      {sessions?.map((s) => <div className="row" key={s.id}>
        <span>{s.current ? "This session" : "Other session"}<br /><small className="muted">Started {fmtWhen(s.created_at)} · expires {fmtWhen(s.expires_at)}</small></span>
        {!s.current && <Button onClick={() => void revoke(s.id)}>Sign out</Button>}
      </div>)}
    </Fold>
    <Fold title="Activity log" hint="Recent changes to your account">
      {activityError ? <><Notice>{activityError}</Notice><Button onClick={() => void loadActivity()}>Try again</Button></>
        : !activity ? <Skeleton /> : !activity.length && <p className="muted">No activity yet.</p>}
      {activity?.slice(0, all ? undefined : 10).map((a) => <div className="row" key={a.id}><span>{describeActivity(a.action)}</span><span className="muted">{fmtWhen(a.created_at)}</span></div>)}
      {activity && activity.length > 10 && <div className="quick after"><Button onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${activity.length}`}</Button></div>}
    </Fold>
    </div></div>
  </div>;
}
