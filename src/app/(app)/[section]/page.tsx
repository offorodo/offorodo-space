import { notFound } from "next/navigation";
import { NAV } from "@/lib/nav";
import { SettingsPanel } from "@/components/SettingsPanel";
import { NotesPanel } from "@/components/NotesPanel";

const sections = NAV.filter((n) => n.href !== "/dashboard");
export const dynamicParams = false;
export const generateStaticParams = () => sections.map((n) => ({ section: n.href.slice(1) }));

function ProjectsPanel() {
  return (
    <section className="projects-page">
      <h1>Projects</h1>
      <p className="muted">A collection of things I build, run and maintain.</p>
      <div className="project-grid">
        <a className="project-card papyra-card" href="https://papyra-bc48.onrender.com/" target="_blank" rel="noreferrer">
          <div className="project-preview papyra-preview" aria-hidden="true">
            <div className="preview-top"><span className="preview-dot" /><span className="preview-dot" /><span className="preview-dot" /><span className="preview-label">PAPYRA · NOTES</span></div>
            <div className="preview-paper"><span className="preview-line short" /><span className="preview-line" /><span className="preview-line medium" /><span className="preview-highlight" /><span className="preview-line" /></div>
            <div className="preview-side"><span /><span /><span /></div>
          </div>
          <div className="project-info"><div><span className="project-kicker">WRITING · PERSONAL</span><h2>Papyra</h2></div><span className="project-open">↗</span></div>
          <p className="muted">A private space for notes, writing and ideas, with Git-based backups.</p>
        </a>
        <a className="project-card teleflac-card" href="https://teleflac-addon.onrender.com/offooooorodooooo/manage" target="_blank" rel="noreferrer">
          <div className="project-preview teleflac-preview" aria-hidden="true">
            <div className="audio-head"><span className="audio-mark">♫</span><span className="audio-brand">TELEFLAC</span><span className="audio-status">● ONLINE</span></div>
            <div className="audio-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            <div className="audio-stats"><span><b>103k+</b> TRACKS INDEXED</span><span><b>4.37 TB</b> LIBRARY</span><span><b>3</b> SOURCES</span></div>
            <div className="audio-progress"><i /></div>
          </div>
          <div className="project-info"><div><span className="project-kicker">MUSIC · TELEGRAM</span><h2>TeleFLAC Addon</h2></div><span className="project-open">↗</span></div>
          <p className="muted">A Telegram-powered music library and streaming add-on, with indexing and service management.</p>
        </a>
      </div>
    </section>
  );
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = sections.find((n) => n.href === `/${section}`);
  if (!item) notFound();
  if (section === "notes") return <NotesPanel />;
  if (section === "settings") return <SettingsPanel />;
  if (section === "projects") return <ProjectsPanel />;
  return <><h1>{item.label}</h1><p className="muted">Not available yet: the Offorodo Space API has no endpoints for this section.</p></>;
}
