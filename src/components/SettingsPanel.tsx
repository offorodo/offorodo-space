"use client";
import { useEffect, useState } from "react";
import { ApiError, getApi, type ActiveSession, type Activity, type ApiStatus, type Session } from "@/lib/api";
import { describeActivity, fmtWhen } from "@/lib/format";
import { toggleTheme } from "@/lib/theme";
import { Button, Field, Notice, Skeleton } from "./ui";
import { toast } from "./toast";

export function SettingsPanel() {
  const [data, setData] = useState<[Session, ApiStatus] | null>(null);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadSecurity() {
    const [s, a] = await Promise.all([getApi().getSessions(), getApi().getActivity()]);
    setSessions(s); setActivity(a);
  }
  useEffect(() => {
    Promise.all([getApi().getSession(), getApi().getStatus()]).then(setData).catch(() => setFailed(true));
    loadSecurity().catch(() => setError("Could not load security details."));
  }, []);

  async function change(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (next !== again) { setError("The new passwords do not match."); return; }
    setBusy(true);
    try {
      await getApi().changePassword(current, next);
      setCurrent(""); setNext(""); setAgain("");
      toast("Password changed. Other sessions were signed out.");
      await loadSecurity();
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not change the password."); }
    finally { setBusy(false); }
  }

  async function revoke(id: string) {
    if (!window.confirm("Sign out this session?")) return;
    try { await getApi().revokeSession(id); toast("Session signed out"); await loadSecurity(); }
    catch { setError("Could not sign out that session."); }
  }

  return <><h1>Settings</h1>
    {failed ? <Notice>Could not load account details. Refresh to try again.</Notice> : !data ? <Skeleton /> :
      <section className="sec">
        <h2>Account</h2>
        <p>Signed in as <strong>{data[0].user.username}</strong> ({data[0].user.role})</p>
        <p className="muted">API {data[1].api}, database {data[1].database}</p>
        <div className="quick"><Button onClick={toggleTheme}>Switch theme</Button></div>
      </section>}
    {error && <Notice>{error}</Notice>}
    <section className="sec">
      <h2>Change password</h2>
      <form onSubmit={change} className="narrow">
        <Field id="current-password" label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Field id="new-password" label="New password (14 characters or more)" type="password" autoComplete="new-password" required minLength={14} value={next} onChange={(e) => setNext(e.target.value)} />
        <Field id="repeat-password" label="Repeat new password" type="password" autoComplete="new-password" required minLength={14} value={again} onChange={(e) => setAgain(e.target.value)} />
        <Button primary type="submit" disabled={busy}>{busy ? "Saving…" : "Change password"}</Button>
      </form>
    </section>
    <section className="sec">
      <h2>Active sessions</h2>
      {sessions.map((s) => <div className="row" key={s.id}>
        <span>{s.current ? "This session" : "Other session"}<br /><small className="muted">Started {fmtWhen(s.created_at)} · expires {fmtWhen(s.expires_at)}</small></span>
        {!s.current && <Button onClick={() => void revoke(s.id)}>Sign out</Button>}
      </div>)}
    </section>
    <section className="sec">
      <h2>Activity log</h2>
      {activity.map((a) => <div className="row" key={a.id}><span>{describeActivity(a.action)}</span><span className="muted">{fmtWhen(a.created_at)}</span></div>)}
    </section>
  </>;
}
