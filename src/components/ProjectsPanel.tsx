"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getApi } from "@/lib/api";
import type { Project, ProjectInput } from "@/lib/api/types";
import { Button, Field, Notice, Skeleton, Empty } from "./ui";
import { Icon } from "./icons";
import { Head, Modal, useHomepage, useView, useThumbnail, ErrorNote } from "./library";
import { Entry, CopyItem } from "./entries";
import { Shot } from "./Shot";
import { useCreate } from "./Shortcuts";
import { useAccess } from "./Access";
import { LinkPreview } from "./LinkPreview";
import { SitePreview } from "./SitePreview";
import { ProjectViewer } from "./ProjectViewer";
import { toast } from "./toast";

const empty: ProjectInput = { title: "", description: "", url: "", repository_url: "", preview_url: "", category: "Other", tags: [], visibility: "private" };
const SUBSTACK_EMBED_PREFIX = "https://embed.offorodo.invalid/substack?code=";
const OPEN_MODE_KEY = "offorodo:project-open-mode:";
type ProjectOpenMode = "dashboard" | "new-tab";

function projectOpenMode(id: string): ProjectOpenMode {
  try { return localStorage.getItem(OPEN_MODE_KEY + id) === "dashboard" ? "dashboard" : "new-tab"; }
  catch { return "new-tab"; }
}

function openProject(project: Project, mode = projectOpenMode(project.id), router?: ReturnType<typeof useRouter>) {
  if (mode === "new-tab") {
    // Open the saved destination itself, not the internal project viewer.
    let destination = project.url;
    if (isSavedSubstackEmbed(destination)) {
      const snippet = decodeSavedSnippet(destination);
      const link = typeof DOMParser !== "undefined"
        ? new DOMParser().parseFromString(snippet, "text/html").querySelector(".substack-post-embed a[href]")?.getAttribute("href")
        : null;
      if (link && /^https?:\/\//i.test(link)) destination = link;
    }
    window.open(destination, "_blank", "noopener,noreferrer");
    return;
  }
  router?.push(`/projects?open=${encodeURIComponent(project.id)}`);
}

function isSavedSubstackEmbed(value: string) {
  return value.startsWith(SUBSTACK_EMBED_PREFIX);
}

function encodeSubstackSnippet(value: string): string | null {
  if (typeof DOMParser === "undefined" || value.length > 20000) return null;
  const parsed = new DOMParser().parseFromString(value, "text/html");
  const embed = parsed.querySelector(".substack-post-embed");
  const link = embed?.querySelector("a[href]");
  if (!embed || !link) return null;
  try {
    const post = new URL(link.getAttribute("href") ?? "");
    if (post.protocol !== "https:" || !["substack.com", "www.substack.com"].includes(post.hostname)) return null;
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return SUBSTACK_EMBED_PREFIX + btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  } catch { return null; }
}

function decodeSavedSnippet(value: string): string {
  if (!value.startsWith(SUBSTACK_EMBED_PREFIX)) return value;
  try {
    const encoded = new URL(value).searchParams.get("code") ?? "";
    const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  } catch { return ""; }
}

function isEmbedSnippet(value: string) {
  return /<\s*(?:div|script|iframe)\b/i.test(value);
}

function ProjectShot({ project }: { project: Project }) {
  const image = useThumbnail(project.url, project.preview_url);
  const letter = <b aria-hidden="true">{project.title.charAt(0).toUpperCase()}</b>;
  return <span className="project-shot"><Shot url={project.url} image={image} fallback={letter} /></span>;
}

export function ProjectsPanel() {
  const { guest } = useAccess();
  const [projects, setProjects] = useState<Project[]>([]);
  const [draft, setDraft] = useState<ProjectInput>(empty);
  const [linkInput, setLinkInput] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [tagsText, setTagsText] = useState("");
  const [openMode, setOpenMode] = useState<ProjectOpenMode>("new-tab");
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
  const look = useView("ProjectsPanel", ordered, x => [x.title, x.url, x.category, x.description, x.tags_json].join(" "));

  const [adding, setAdding] = useState(false);
  const [previewing, setPreviewing] = useState<Project | null>(null);
  const home = useHomepage("project", setError);
  const router = useRouter();
  const openId = useSearchParams().get("open");

  function reset() {
    setAdding(false);
    setDraft(empty); setLinkInput(""); setTagsText(""); setEditing(null);
  }

  function startEdit(project: Project) {
    setEditing(project.id);
    setDraft({ title: project.title, description: project.description, url: project.url, repository_url: project.repository_url ?? "", preview_url: project.preview_url ?? "", category: project.category, visibility: project.visibility, sort_order: project.sort_order, tags: JSON.parse(project.tags_json || "[]") as string[] });
    setLinkInput(decodeSavedSnippet(project.url));
    setOpenMode(projectOpenMode(project.id));
    setTagsText((JSON.parse(project.tags_json || "[]") as string[]).join(", "));
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    const rawLink = linkInput.trim();
    const encodedEmbed = isEmbedSnippet(rawLink) ? encodeSubstackSnippet(rawLink) : null;
    if (isEmbedSnippet(rawLink) && !encodedEmbed) {
      setError("Paste a valid Substack embed snippet containing its .substack-post-embed block and Substack post link.");
      setBusy(false);
      return;
    }
    const input: ProjectInput = { ...draft, title: draft.title?.trim(), url: encodedEmbed ?? rawLink, repository_url: draft.repository_url?.trim() || null, preview_url: draft.preview_url?.trim() || null, tags: tagsText.split(",").map((tag) => tag.trim()).filter(Boolean) };
    try {
      const saved = editing
        ? await getApi().updateProject(editing, input)
        : await getApi().createProject(input);
      localStorage.setItem(OPEN_MODE_KEY + saved.id, openMode);
      await refresh(); reset();
    } catch { setError("Could not save this project. Check the URLs and try again."); }
    finally { setBusy(false); }
  }

  async function remove(project: Project) {
    setBusy(true); setError("");
    try {
      await getApi().deleteProject(project.id);
      setProjects((items) => items.filter((item) => item.id !== project.id));
      if (editing === project.id) reset();
      toast("Moved to trash", async () => {
        try { await getApi().restore("project", project.id); await refresh(); }
        catch { setError("Could not restore this project. Look in Trash."); }
      });
    } catch { setError("Could not delete this project."); }
    finally { setBusy(false); }
  }

  async function run(action: () => Promise<unknown>, done: string, problem: string) {
    setBusy(true); setError("");
    try { await action(); await refresh(); toast(done); }
    catch { setError(problem); await refresh().catch(() => {}); }
    finally { setBusy(false); }
  }

  const duplicate = (p: Project) => run(() => getApi().createProject({ title: `${p.title} copy`.slice(0, 160), description: p.description, url: p.url, repository_url: p.repository_url, preview_url: p.preview_url, category: p.category, tags: JSON.parse(p.tags_json || "[]") as string[], visibility: "private" }), "Duplicated as private", "Could not duplicate this project.");

  const setVisibility = (p: Project) => {
    const visibility = p.visibility === "public" ? "private" : "public";
    if (visibility === "public" && !window.confirm(`Make “${p.title}” visible to everyone?`)) return;
    return run(() => getApi().updateProject(p.id, { visibility }), `Now ${visibility}`, "Could not change visibility.");
  };

  const move = (index: number, step: -1 | 1) => {
    const next = [...ordered];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    return run(async () => {
      for (const [position, p] of next.entries()) if (p.sort_order !== position) await getApi().updateProject(p.id, { sort_order: position });
    }, "Order saved", "Could not save the new order.");
  };

  async function publish(project: Project) {
    if (!home.has(project.id) && project.visibility !== "public") {
      if (!window.confirm(`Make “${project.title}” public and show it on your homepage?`)) return;
      try {
        await getApi().updateProject(project.id, { title: project.title, description: project.description, url: project.url, repository_url: project.repository_url, preview_url: project.preview_url, category: project.category, sort_order: project.sort_order, tags: JSON.parse(project.tags_json || "[]") as string[], visibility: "public" });
        await refresh();
      } catch { setError("Could not make this public."); return; }
    }
    await home.toggle(project.id, projects.filter((x) => x.visibility === "public").map((x) => x.id));
  }

  useCreate("project", () => { reset(); setAdding(true); }, !loading && !openId);
  if (loading) return <><h1>Projects</h1><Skeleton lines={5} /></>;

  const opened = openId ? projects.find((project) => project.id === openId) : null;
  if (opened) return <ProjectViewer project={opened} />;
  if (openId) return <section><Head title="Projects" onAdd={() => { reset(); setAdding(true); }} /><p className="muted">That project could not be found. It may have been deleted.</p></section>;

  return <section>
    <Head title="Projects" onAdd={() => { reset(); setAdding(true); }} />
    {error && <ErrorNote text={error} />}
    {look.toolbar}
    {look.none && <p className="muted">Nothing matches your search.</p>}
    <ul className={`entries sheet projects as-${look.view}`}>
      {look.shown.map(project => <Entry key={project.id} title={project.title} onOpen={() => openProject(project, undefined, router)}
        lead={<ProjectShot project={project} />}
        summary={project.description}
        meta={[isSavedSubstackEmbed(project.url) ? "Substack embed" : new URL(project.url).hostname.replace(/^www\./, ""), project.visibility !== "private" && project.visibility, home.has(project.id) && "on homepage"].filter(Boolean).join(" · ")}>
          <button type="button" onClick={() => openProject(project, undefined, router)}>Open</button>
          {!guest && <button type="button" onClick={() => startEdit(project)}>Edit</button>}
          <CopyItem text={project.url} label="Copy link" />
          {project.repository_url && <CopyItem text={project.repository_url} label="Copy repository link" />}
          {!guest && <button type="button" onClick={() => void publish(project)}>{home.has(project.id) ? "Remove from homepage" : "Add to homepage"}</button>}
          {!guest && <button type="button" disabled={busy} onClick={() => void setVisibility(project)}>{project.visibility === "public" ? "Make private" : "Make public"}</button>}
          <button type="button" disabled={busy} onClick={() => void duplicate(project)}>Duplicate</button>
          {!guest && look.sort === "default" && look.shown.length === ordered.length && <>
            <button type="button" disabled={busy || ordered.indexOf(project) === 0} onClick={() => void move(ordered.indexOf(project), -1)}>Move earlier</button>
            <button type="button" disabled={busy || ordered.indexOf(project) === ordered.length - 1} onClick={() => void move(ordered.indexOf(project), 1)}>Move later</button>
          </>}
          {!guest && <button type="button" className="danger" disabled={busy} onClick={() => void remove(project)}>Delete</button>}
      </Entry>)}
    </ul>
    {!ordered.length && !error && <Empty title="No projects yet" hint="Paste a link and the name and preview are filled in for you." action="Add a project" onAction={() => { reset(); setAdding(true); }} />}
    {previewing && <SitePreview url={previewing.url} title={previewing.title} onClose={() => setPreviewing(null)} />}
    {(adding || editing) && <Modal title={editing ? "Edit project" : "New project"} onClose={reset}>
      <form onSubmit={save}>{error && <Notice>{error}</Notice>}
      <label className="field"><span>Website link or embed code</span><textarea id="project-url" className="input" rows={isEmbedSnippet(linkInput) ? 7 : 2} value={linkInput} onChange={(e) => { setLinkInput(e.target.value); setDraft((d) => ({ ...d, url: e.target.value, title: d.title || (isEmbedSnippet(e.target.value) ? "Substack embed" : "") })); }} required autoFocus placeholder="Paste a website URL or Substack embed HTML" /></label>
      <p className="muted">Paste a normal website URL, or paste the complete Substack embed snippet.</p>\n      <div className="field">
        <span>Open</span>
        <div className="open-mode-pill" role="group" aria-label="Open destination">
          <button type="button" className={openMode === "new-tab" ? "active" : ""} aria-pressed={openMode === "new-tab"} onClick={() => setOpenMode("new-tab")}><Icon name="external" /> New tab</button>
          <button type="button" className={openMode === "dashboard" ? "active" : ""} aria-pressed={openMode === "dashboard"} onClick={() => setOpenMode("dashboard")}><Icon name="dashboard" /> Dashboard</button>
        </div>
      </div>
      {!isEmbedSnippet(linkInput) && <LinkPreview url={linkInput} onMeta={(m, old) => setDraft((d) => ({ ...d,
        title: !d.title || d.title === old?.title ? m.title : d.title,
        description: !d.description || d.description === old?.description ? m.description : d.description,
        preview_url: !d.preview_url || d.preview_url === old?.image ? m.image : d.preview_url,
        repository_url: d.repository_url || (/^https:\/\/github\.com\/[^/]+\/[^/]+/.test(d.url ?? "") ? d.url : ""),
      }))} />}
      <Field id="project-title" label="Name" value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required maxLength={160} />
      <details><summary>More options</summary>
      <Field id="project-repository" label="Repository link" type="url" value={draft.repository_url ?? ""} onChange={(e) => setDraft({ ...draft, repository_url: e.target.value })} />
      <Field id="project-preview" label="Preview image link" type="url" value={draft.preview_url ?? ""} onChange={(e) => setDraft({ ...draft, preview_url: e.target.value })} />
      <Field id="project-category" label="Category" value={draft.category ?? ""} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
      <Field id="project-tags" label="Tags (comma separated)" value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
      <label className="field"><span>Description</span><textarea className="input" rows={3} maxLength={2000} value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
      {!guest && <label className="field"><span>Visibility</span><select className="input" value={draft.visibility ?? "private"} onChange={(e) => setDraft({ ...draft, visibility: e.target.value as ProjectInput["visibility"] })}><option value="private">Private</option><option value="unlisted">Unlisted</option><option value="public">Public</option></select></label>}
      </details>
      <div className="dialog-actions"><Button primary type="submit" disabled={busy || !draft.title?.trim() || !linkInput.trim()}>{busy ? "Saving…" : editing ? "Save changes" : "Add project"}</Button></div>
    </form>
    </Modal>}
  </section>;
}
