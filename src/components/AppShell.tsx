"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, getApi, type Session } from "@/lib/api";
import { NAV } from "@/lib/nav";
import { QuickCapture } from "./QuickCapture";
import { Button, Notice, Skeleton } from "./ui";

const ICONS: Record<string, string> = {
  "/dashboard": "M3 11 12 4l9 7M5 10v10h14V10",
  "/pages": "M6 3h9l4 4v14H6zM15 3v4h4",
  "/homepage": "M3 5h18v14H3zM3 9h18",
  "/notes": "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  "/projects": "M3 6h6l2 2h10v11H3z",
  "/bookmarks": "M6 3h12v18l-6-4-6 4z",
  "/collections": "M4 8h16v12H4zM7 4h10",
  "/gallery": "M3 5h18v14H3zM3 17l6-6 5 5 3-3 4 4",
  "/files": "M8 7h12v14H8zM4 17V3h12",
  "/settings": "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
};
const Icon = ({ href }: { href: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[href] ?? "M7 17 17 7M9 7h8v8"} /></svg>;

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
          {NAV.filter((n) => !["/pages", "/gallery", "/files"].includes(n.href)).map((n) => n.href.startsWith("https://")
            ? <a key={n.href} href={n.href}><Icon href={n.href} />{n.label}</a>
            : <Link key={n.href} href={n.href} aria-current={path.startsWith(n.href) ? "page" : undefined}><Icon href={n.href} />{n.label}</Link>)}
        </nav>
        <div className="side-foot"><Button onClick={signOut}>Sign out</Button></div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
