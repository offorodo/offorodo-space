import Link from "next/link";

export default function PublicHome() {
  return (
    <main className="public-home">
      <header>
        <strong>Offorodo Space</strong>
        <nav style={{display:"flex",alignItems:"center",gap:22}}>
          <Link href="/projects">Projects</Link>
          <Link href="/notes">Notes</Link>
          <Link href="/dashboard">Owner dashboard</Link>
        </nav>
      </header>

      <section className="home-hero">
        <p className="home-kicker">A PERSONAL ARCHIVE · EST. 2026</p>
        <h1 className="home-title">A place for things<br/>worth <em>keeping.</em></h1>
        <p className="home-lede">An evolving collection of projects, notes, photographs and ideas — gathered with care, made to be returned to.</p>
        <div style={{display:"flex",gap:12,marginTop:32,flexWrap:"wrap"}}>
          <Link className="btn primary" href="/projects">Explore the collection ↗</Link>
          <Link className="btn" href="/login">Enter your space</Link>
        </div>
      </section>

      <hr className="home-rule"/>
      <section className="home-section">
        <div className="home-section-head"><h2>SELECTED WORKS</h2><Link href="/projects" style={{fontSize:12}}>View all ↗</Link></div>
        <div className="home-projects">
          <a className="home-project" href="https://papyra-bc48.onrender.com/" target="_blank" rel="noopener noreferrer">
            <span className="home-index">01 / WRITING & THOUGHT</span>
            <strong>Papyra ↗</strong>
            <p>A quiet place for notes, journals and the thoughts worth holding on to.</p>
          </a>
          <a className="home-project" href="https://teleflac-addon.onrender.com/offooooorodooooo/manage" target="_blank" rel="noopener noreferrer">
            <span className="home-index">02 / MUSIC & SOFTWARE</span>
            <strong>TeleFLAC ↗</strong>
            <p>A personal music library, shaped around discovery, organization and listening.</p>
          </a>
        </div>
      </section>

      <section className="home-about" id="about">
        <h2>THE SPACE</h2>
        <p>A digital home for the things I make and keep. Part workshop, part commonplace book — always a work in progress.</p>
      </section>
      <footer className="muted">© {new Date().getFullYear()} Offorodo Space <span style={{float:"right"}}>MADE WITH INTENTION</span></footer>
    </main>
  );
}
