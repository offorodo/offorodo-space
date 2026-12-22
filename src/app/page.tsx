import Link from "next/link";

export default function PublicHome() {
  return (
    <main className="public-home" style={{ maxWidth: 1080, margin: "0 auto", padding: "64px 24px" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <strong style={{ fontSize: 20 }}>Offorodo Space</strong>
        <nav style={{ display: "flex", gap: 18 }}>
          <Link href="/dashboard">Owner dashboard</Link>
          <Link href="/login">Sign in</Link>
        </nav>
      </header>
      <section style={{ padding: "clamp(72px, 14vw, 150px) 0 90px", maxWidth: 760 }}>
        <p className="muted">PERSONAL SPACE · PROJECTS · NOTES</p>
        <h1 style={{ fontSize: "clamp(42px, 8vw, 76px)", lineHeight: 1.04, letterSpacing: "-0.05em", margin: "18px 0" }}>
          A home for the things I make and keep.
        </h1>
        <p className="muted" style={{ fontSize: 19, lineHeight: 1.7, maxWidth: 620 }}>
          Projects, writing and selected moments — gathered in one simple space.
        </p>
        <div style={{ display: "flex", gap: 12, marginTop: 28, flexWrap: "wrap" }}>
          <Link className="btn primary" href="/dashboard">Open dashboard</Link>
          <a className="btn" href="#about">Explore</a>
        </div>
      </section>
      <section id="about" style={{ borderTop: "1px solid var(--border, #ddd)", padding: "28px 0" }}>
        <h2>Offorodo Space</h2>
        <p className="muted">A personal website and content hub. Public sections will appear here as they are published.</p>
      </section>
      <footer className="muted" style={{ padding: "28px 0", fontSize: 13 }}>© {new Date().getFullYear()} Offorodo Space</footer>
    </main>
  );
}
