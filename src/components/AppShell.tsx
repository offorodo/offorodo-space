"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, getApi, type Session } from "@/lib/api";
import { NAV } from "@/lib/nav";
import { QuickCapture } from "./QuickCapture";
import { Button, Notice, Skeleton } from "./ui";

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const c = new AbortController();
    getApi().getSession(c.signal).then(setSession).catch((e) => {
      if (c.signal.aborted) return;
      if (e instanceof ApiError && e.kind === "unauthorized") router.replace("/login");
      else setError("Could not check your session. Try again in a moment.");
    });
    return () => c.abort();
  }, [router]);

  if (error) return <main className="center"><Notice>{error}</Notice></main>;
  if (!session) return <main className="center" aria-busy="true"><div className="card"><Skeleton /></div></main>;

  async function signOut() { await getApi().logout().catch(() => {}); router.replace("/login"); }

  return (
    <div className="shell">
      <aside className="side">
        <Link className="brand" href="/" aria-label="Offorodo Space home">Offorodo Space</Link>
        <QuickCapture />
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => n.href.startsWith("https://")
            ? <a key={n.href} href={n.href}>{n.label}</a>
            : <Link key={n.href} href={n.href} aria-current={path.startsWith(n.href) ? "page" : undefined}>{n.label}</Link>)}
        </nav>
        <div style={{ padding: "16px 12px" }}><Button onClick={signOut}>Sign out</Button></div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
