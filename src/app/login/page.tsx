"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getApi } from "@/lib/api";
import { Button, Field, Notice } from "@/components/ui";

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  return (
    <main className="center"><form className="card" method="post" onSubmit={submit}>
      <h1>Sign in</h1><p className="muted" style={{ marginBottom: 24 }}>Offorodo Space is private.</p>
      <Field id="username" name="username" label="Username" autoComplete="username" required />
      <Field id="password" name="password" label="Password" type="password" autoComplete="current-password" required />
      {error && <div role="alert"><Notice>{error}</Notice></div>}
      <Button primary type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
    </form></main>
  );
}
