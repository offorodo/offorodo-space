"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getApi } from "@/lib/api";
import { Button, Field, Notice } from "@/components/ui";

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [done, setDone] = useState("");

  function swap(next: boolean) { setForgot(next); setError(null); setDone(""); }

  async function recover(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next = String(data.get("new-password"));
    setError(null);
    if (next !== String(data.get("repeat-password"))) { setError("The new passwords do not match."); return; }
    setBusy(true);
    try {
      await getApi().recoverPassword(String(data.get("username")), String(data.get("code")), next);
      swap(false); setDone("Password changed. Sign in with your new password.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await getApi().login(String(data.get("username")), String(data.get("password")));
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  }

  if (forgot) return (
    <main className="center"><form key="recover" className="card" method="post" onSubmit={recover}>
      <h1>Reset password</h1><p className="muted" style={{ marginBottom: 24 }}>Use one of the recovery codes you saved from Settings. Each works once.</p>
      <Field id="username" name="username" label="Username" autoComplete="username" required />
      <Field id="code" name="code" label="Recovery code" autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
      <Field id="new-password" name="new-password" label="New password (14 characters or more)" type="password" autoComplete="new-password" minLength={14} required />
      <Field id="repeat-password" name="repeat-password" label="Repeat new password" type="password" autoComplete="new-password" minLength={14} required />
      {error && <div role="alert"><Notice>{error}</Notice></div>}
      <Button primary type="submit" disabled={busy}>{busy ? "Resetting…" : "Reset password"}</Button>
      <Button type="button" onClick={() => swap(false)}>Back to sign in</Button>
      <p className="muted">No codes left? Reset it from a terminal with <code>scripts/reset-owner-password.mjs</code> in the API project.</p>
    </form></main>
  );

  return (
    <main className="center"><form key="login" className="card" method="post" onSubmit={submit}>
      <h1>Sign in</h1><p className="muted" style={{ marginBottom: 24 }}>Offorodo Space is private.</p>
      <Field id="username" name="username" label="Username" autoComplete="username" required />
      <Field id="password" name="password" label="Password" type="password" autoComplete="current-password" required />
      {done && <p role="status">{done}</p>}
      {error && <div role="alert"><Notice>{error}</Notice></div>}
      <Button primary type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      <Button type="button" onClick={() => swap(true)}>Forgot password?</Button>
    </form></main>
  );
}
