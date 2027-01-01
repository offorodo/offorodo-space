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
    link.href = URL.createObjectURL(new Blob([`Offorodo Space recovery codes. Each works once.\n\n${codes!.join("\n")}\n`], { type: "text/plain" }));
    link.download = "offorodo-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return <Fold title="Recovery codes" hint="Reset a forgotten password">
    <p className="muted">These reset your password if you forget it. {remaining === null ? "" : remaining ? `${remaining} unused.` : "You have none yet."}</p>
    {codes ? <>
      <p><strong>Save these now. They are not shown again.</strong></p>
      <pre>{codes.join("\n")}</pre>
      <div className="quick"><Button primary onClick={download}>Download</Button><Button onClick={() => void navigator.clipboard.writeText(codes.join("\n")).then(() => toast("Codes copied"))}>Copy</Button><Button onClick={() => setCodes(null)}>I have saved them</Button></div>
    </> : <form onSubmit={create} className="narrow">
      <Field id="recovery-password" label="Current password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <Notice>{error}</Notice>}
      <Button primary type="submit" disabled={busy}>{busy ? "Making…" : "Make new codes"}</Button>
    </form>}
  </Fold>;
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
    <p className="muted">Your account and security. Backups and maintenance are under <Link href="/admin">Admin</Link>.</p>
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
