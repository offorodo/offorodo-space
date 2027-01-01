"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { offlineStore } from "@/lib/offline/store";
import { ApiError, getApi } from "@/lib/api";
import { Button, Field, Notice } from "@/components/ui";

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // "email" asks for a link, "code" uses a recovery code, "link" sets the password after opening the email.
  const [view, setView] = useState<"signin" | "email" | "code" | "link" | "guest">("signin");
  const [token, setToken] = useState("");
  const [done, setDone] = useState("");

  function swap(next: typeof view) { setView(next); setError(null); setDone(""); }

  // The token is read once and removed from the address bar and history.
  useEffect(() => {
    const open = () => {
      if (window.location.hash === "#ended") {
        window.history.replaceState(null, "", window.location.pathname);
        setView("signin"); setDone("Your temporary access has ended.");
        return;
      }
      const found = /^#reset=([\w-]+)$/.exec(window.location.hash)?.[1];
      if (!found) return;
      window.history.replaceState(null, "", window.location.pathname);
      setToken(found); setView("link"); setError(null); setDone("");
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  async function sendLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const username = String(new FormData(e.currentTarget).get("username"));
    setBusy(true); setError(null); setDone("");
    try {
      await getApi().emailResetLink(username);
      setDone("If that username is right, a reset link is on its way. It works for 15 minutes. Check spam too.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  }

  async function recover(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next = String(data.get("new-password"));
    setError(null);
    if (next !== String(data.get("repeat-password"))) { setError("The new passwords do not match."); return; }
    setBusy(true);
    try {
      if (view === "link") await getApi().resetPassword(token, next);
      else await getApi().recoverPassword(String(data.get("username")), String(data.get("code")), next);
      swap("signin"); setDone("Password changed. Sign in with your new password.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  }

  async function useTemporary(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("temporary"));
    setBusy(true); setError(null);
    try {
      const session = await getApi().guestLogin(password);
      await offlineStore.setPreference("offline:trusted-device", false).catch(() => {});
      router.replace(`/${session.guest?.sections[0] ?? "notes"}`);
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

  if (view === "guest") return (
    <main className="center"><form key="guest" className="card" method="post" onSubmit={useTemporary}>
      <h1>Temporary password</h1><p className="muted" style={{ marginBottom: 24 }}>Enter the password you were given.</p>
      <Field id="temporary" name="temporary" label="Temporary password" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} required />
      {error && <div role="alert"><Notice>{error}</Notice></div>}
      <Button primary type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      <Button type="button" onClick={() => swap("signin")}>Back to sign in</Button>
    </form></main>
  );

  if (view === "email") return (
    <main className="center"><form key="email" className="card" method="post" onSubmit={sendLink}>
      <h1>Forgot password</h1><p className="muted" style={{ marginBottom: 24 }}>We will email a reset link to the recovery address.</p>
      <Field id="username" name="username" label="Username" autoComplete="username" required />
      {error && <div role="alert"><Notice>{error}</Notice></div>}
      {done && <p role="status">{done}</p>}
      <Button primary type="submit" disabled={busy}>{busy ? "Sending…" : "Email me a link"}</Button>
      <Button type="button" onClick={() => swap("code")}>Use a recovery code</Button>
      <Button type="button" onClick={() => swap("signin")}>Back to sign in</Button>
    </form></main>
  );

  if (view === "code" || view === "link") return (
    <main className="center"><form key={view} className="card" method="post" onSubmit={recover}>
      <h1>Reset password</h1><p className="muted" style={{ marginBottom: 24 }}>{view === "link" ? "Choose a new password." : "Use one of the recovery codes you saved from Settings. Each works once."}</p>
      {view === "code" && <>
        <Field id="username" name="username" label="Username" autoComplete="username" required />
        <Field id="code" name="code" label="Recovery code" autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
      </>}
      <Field id="new-password" name="new-password" label="New password (14 characters or more)" type="password" autoComplete="new-password" minLength={14} required />
      <Field id="repeat-password" name="repeat-password" label="Repeat new password" type="password" autoComplete="new-password" minLength={14} required />
      {error && <div role="alert"><Notice>{error}</Notice></div>}
      <Button primary type="submit" disabled={busy}>{busy ? "Resetting…" : "Reset password"}</Button>
      {view === "link" && <Button type="button" onClick={() => swap("email")}>Ask for a new link</Button>}
      <Button type="button" onClick={() => swap("signin")}>Back to sign in</Button>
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
      <Button type="button" onClick={() => swap("guest")}>Use a temporary password</Button>
      <Button type="button" onClick={() => swap("email")}>Forgot password?</Button>
    </form></main>
  );
}
