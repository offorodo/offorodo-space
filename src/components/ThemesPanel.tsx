"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { getApi } from "@/lib/api";
import { Notice, Skeleton } from "./ui";
import { toast } from "./toast";

type Theme = { id: string; name: string; base: string; css: string };
type State = { active: string; themes: Theme[] };

const BUILT_IN = [{ id: "classic", name: "Classic book" }, { id: "painted", name: "Painted frontispiece" }];

/** The real homepage at desktop size, scaled to fit. Custom CSS is added on top, including unsaved edits. */
function Frame({ base, css, title, live = false }: { base: string; css: string; title: string; live?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0.25);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 1280));
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!loads || !doc) return;
    const style = doc.getElementById("theme-preview") ?? doc.body.appendChild(Object.assign(doc.createElement("style"), { id: "theme-preview" }));
    style.textContent = css;
  }, [css, loads]);
  return <div ref={box} className={live ? "theme-frame live" : "theme-frame"}>
    <iframe ref={frame} src={`/?preview=${base}`} title={title} loading="lazy" tabIndex={live ? 0 : -1} style={{ transform: `scale(${scale})` }} onLoad={() => setLoads((n) => n + 1)} />
  </div>;
}

export function ThemesPanel() {
  const [state, setState] = useState<State | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState("");

  useEffect(() => {
    apiFetch<{ data: State }>("/api/v1/theme").then((r) => setState(r.data), () => setError("Could not load themes."));
  }, []);

  if (!state) return error ? <Notice>{error}</Notice> : <Skeleton />;

  const all = [...BUILT_IN.map((b) => ({ ...b, base: b.id, css: "" })), ...state.themes];
  const open = all.find((t) => t.id === shown);

  async function save(next: State) {
    setSaving(true); setError("");
    try {
      const { csrf_token } = await getApi().getSession();
      const r = await apiFetch<{ data: State }>("/api/v1/theme", { method: "PATCH", headers: { "X-CSRF-Token": csrf_token }, body: next });
      setState(r.data);
      toast("Theme saved");
    } catch {
      setError("Could not save. Check that each theme has a name and its CSS is under 50,000 characters.");
    } finally { setSaving(false); }
  }
  const edit = (id: string, patch: Partial<Theme>) => setState({ ...state, themes: state.themes.map((t) => t.id === id ? { ...t, ...patch } : t) });
  const add = () => setState({ ...state, themes: [...state.themes, { id: `custom-${Date.now()}`, name: "New theme", base: "painted", css: "" }] });
  const remove = (id: string) => { if (window.confirm("Delete this theme?")) save({ active: state.active === id ? "classic" : state.active, themes: state.themes.filter((t) => t.id !== id) }); };

  return <div style={{ display: "grid", gap: 16, maxWidth: 960 }}>
    <h1>Themes</h1>
    {error && <Notice>{error}</Notice>}
    <p className="muted">Hover a theme and press Select. It saves straight away.</p>
    <div className="themes">
      {all.map((t) => <article className="theme-card" key={t.id} data-active={state.active === t.id}>
        <div className="theme-shot">
          <Frame base={t.base} css={t.css} title={`${t.name} preview`} />
          <div className="theme-actions">
            <button type="button" className="btn" disabled={saving || state.active === t.id} onClick={() => save({ ...state, active: t.id })}>{state.active === t.id ? "✓ Selected" : "Select"}</button>
            <button type="button" className="btn" onClick={() => setShown(t.id)}>Full preview</button>
          </div>
        </div>
        <div className="theme-foot"><strong>{t.name || "Untitled"}</strong>{state.active === t.id && <span className="muted">✓ Live</span>}</div>
      </article>)}
    </div>
    {open && <section className="theme-big">
      <div className="theme-foot"><strong>Previewing {open.name}</strong><button type="button" className="mini" onClick={() => setShown("")}>Close</button></div>
      <Frame key={open.id} base={open.base} css={open.css} title="Full preview" live />
    </section>}
    {state.themes.map((t) => <fieldset key={t.id} style={{ display: "grid", gap: 8 }}>
      <legend>{t.name || "Untitled"}</legend>
      <label>Name <input value={t.name} maxLength={60} onChange={(e) => edit(t.id, { name: e.target.value })} /></label>
      <label>Layout <select value={t.base} onChange={(e) => edit(t.id, { base: e.target.value })}>{BUILT_IN.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label>CSS<textarea rows={10} style={{ width: "100%", fontFamily: "monospace" }} value={t.css} onChange={(e) => edit(t.id, { css: e.target.value })} /></label>
      <button type="button" onClick={() => remove(t.id)}>Delete theme</button>
    </fieldset>)}
    <div style={{ display: "flex", gap: 8 }}>
      <button type="button" onClick={add} disabled={state.themes.length >= 10}>Add theme</button>
      <button type="button" onClick={() => save(state)} disabled={saving}>Save changes</button>
    </div>
  </div>;
}
