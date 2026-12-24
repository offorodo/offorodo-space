import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Offorodo | Personal Website",
  description: "Welcome to Offorodo's personal website—a home for projects, ideas, and a growing digital presence.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Offorodo | Personal Website",
    description: "A home for Offorodo's projects, ideas, and digital presence.",
    url: "https://offorodo-space.vercel.app/",
    type: "website",
  },
};

export default function HomePage() {
  return (
    <main style={{ maxWidth: 860, margin: "0 auto", padding: "clamp(28px, 7vw, 80px) 24px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, marginBottom: "clamp(64px, 12vw, 120px)" }}>
        <Link href="/" aria-label="Offorodo home" style={{ fontWeight: 700, textDecoration: "none", letterSpacing: ".04em" }}>OFFORODO</Link>
        <Link href="/login">Private space sign in ↗</Link>
      </header>
      <section aria-labelledby="welcome-heading">
        <p className="muted" style={{ marginBottom: 16 }}>PERSONAL WEBSITE</p>
        <h1 id="welcome-heading">Hello, I’m Offorodo.</h1>
        <p style={{ fontSize: "clamp(17px, 2.5vw, 21px)", maxWidth: 620, marginTop: 24 }}>
          Welcome to my corner of the internet—a home for my projects, ideas, and things I’m building.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 36 }}>
          <Link href="/login" style={{ display: "inline-block", background: "var(--fg)", color: "var(--bg)", padding: "10px 18px", borderRadius: 6, textDecoration: "none" }}>Enter private space</Link>
        </div>
      </section>
      <footer style={{ borderTop: "1px solid var(--line)", marginTop: "clamp(72px, 12vw, 120px)", paddingTop: 20 }} className="muted">
        <p>Offorodo Space · Personal website</p>
      </footer>
    </main>
  );
}
