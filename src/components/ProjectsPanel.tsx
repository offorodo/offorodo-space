"use client";

import { useEffect, useMemo, useState } from "react";
import { getApi } from "@/lib/api";
import type { Project, ProjectInput } from "@/lib/api/types";
import { Button, Field, Notice, Skeleton } from "./ui";

const empty: ProjectInput = { title: "", description: "", url: "", repository_url: "", preview_url: "", category: "Other", tags: [], visibility: "private" };

export function ProjectsPanel() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [draft, setDraft] = useState<ProjectInput>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [tagsText, setTagsText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refresh() {
    setProjects(await getApi().getProjects());
  }

  useEffect(() => {
    const controller = new AbortController();
    getApi().getProjects(controller.signal).then(setProjects)
      .catch(() => { if (!controller.signal.aborted) setError("Could not load your projects."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const ordered = useMemo(() => [...projects].sort((a, b) => a.sort_order - b.sort_order || b.updated_at.localeCompare(a.updated_at)), [projects]);

  function reset() {
    setDraft(empty); setTagsText(""); setEditing(null);
  }

  function startEdit(project: Project) {
    setEditing(project.id);
    setDraft({ title: project.title, description: project.description, url: project.url, repository_url: project.repository_url ?? "", preview_url: project.preview_url ?? "", category: project.category, visibility: project.visibility, sort_order: project.sort_order, tags: JSON.parse(project.tags_json || "[]") as string[] });
    setTagsText((JSON.parse(project.tags_json || "[]") as string[]).join(", "));
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    const input: ProjectInput = { ...draft, title: draft.title?.trim(), url: draft.url?.trim(), repository_url: draft.repository_url?.trim() || null, preview_url: draft.preview_url?.trim() || null, tags: tagsText.split(",").map((tag) => tag.trim()).filter(Boolean) };
    try {
      if (editing) await getApi().updateProject(editing, input);
      else await getApi().createProject(input);
      await refresh(); reset();
    } catch { setError("Could not save this project. Check the URLs and try again."); }
    finally { setBusy(false); }
  }

  async function remove(project: Project) {
    if (!window.confirm(`Delete “${project.title}” from your vault?`)) return;
    setBusy(true); setError("");
    try { await getApi().deleteProject(project.id); setProjects((items) => items.filter((item) => item.id !== project.id)); if (editing === project.id) reset(); }
    catch { setError("Could not delete this project."); }
    finally { setBusy(false); }
  }

  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); }
    catch { setError("Clipboard access was unavailable. You can copy the URL from the project editor."); }
  }

  if (loading) return <><h1>Projects</h1><Skeleton lines={5} /></>;

  return <section className="projects-page">
    <h1>Projects</h1>
    <p className="muted">Your private project library. Choose what, if anything, becomes public.</p>
    {error && <div role="alert"><Notice>{error}</Notice></div>}
    <form className="card" onSubmit={save} style={{ maxWidth: 760, margin: "20px 0 28px" }}>
      <h2>{editing ? "Edit project" : "Add a project"}</h2>
      <Field id="project-title" label="Project name" value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required maxLength={160} />
      <Field id="project-url" label="Project URL" type="url" value={draft.url ?? ""} onChange={(e) => setDraft({ ...draft, url: e.target.value })} required placeholder="https://example.com" />
      <Field id="project-repository" label="Repository URL (optional)" type="url" value={draft.repository_url ?? ""} onChange={(e) => setDraft({ ...draft, repository_url: e.target.value })} />
      <Field id="project-preview" label="Preview image URL (optional)" type="url" value={draft.preview_url ?? ""} onChange={(e) => setDraft({ ...draft, preview_url: e.target.value })} />
      <Field id="project-category" label="Category" value={draft.category ?? "Other"} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
      <Field id="project-tags" label="Tags (comma separated)" value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
      <label className="field"><span>Description</span><textarea className="input" rows={3} maxLength={2000} value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
      <label className="field"><span>Visibility</span><select className="input" value={draft.visibility ?? "private"} onChange={(e) => setDraft({ ...draft, visibility: e.target.value as ProjectInput["visibility"] })}><option value="private">Private — only me</option><option value="unlisted">Unlisted — direct link only</option><option value="public">Public — eligible for homepage</option></select></label>
      <div style={{ display: "flex", gap: 8, marginTop: 14 }}><Button primary type="submit" disabled={busy || !draft.title?.trim() || !draft.url?.trim()}>{busy ? "Saving…" : editing ? "Save changes" : "Add project"}</Button>{editing && <Button type="button" onClick={reset}>Cancel</Button>}</div>
    </form>
    <div className="project-grid">
      {ordered.map((project) => <article className="project-card" key={project.id}>
        <a className="project-preview" href={project.url} target="_blank" rel="noreferrer" aria-label={`Open ${project.title}`}>
          {project.preview_url ? <img src={project.preview_url} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div className="preview-paper"><span className="preview-line short" /><span className="preview-line" /><span className="preview-line medium" /><span className="preview-highlight" /></div>}
        </a>
        <div className="project-info"><div><span className="project-kicker">{project.category}</span><h2>{project.title}</h2></div><span className="project-open">↗</span></div>
        <p className="muted">{project.description || "No description yet."}</p>
        <p className="muted" style={{ fontSize: 12 }}> {project.visibility === "public" ? "Public" : project.visibility === "unlisted" ? "Unlisted" : "Private"}{project.tags_json !== "[]" ? " · " + (JSON.parse(project.tags_json) as string[]).join(", ") : ""}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><Button onClick={() => startEdit(project)}>Edit</Button><Button onClick={() => void copy(project.url)}>Copy link</Button>{project.repository_url && <Button onClick={() => void copy(project.repository_url!)}>Copy repo</Button>}<Button onClick={() => void remove(project)} disabled={busy}>Delete</Button></div>
      </article>)}
    </div>
    {!ordered.length && <p className="muted">Your project library is empty. Add your first project above.</p>}
  </section>;
}
