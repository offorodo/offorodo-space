"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { getApi } from "@/lib/api";
import { Button, Field, Notice, Skeleton } from "./ui";
import { Head, ErrorNote } from "./library";
import { toast } from "./toast";

type Theme = { id: string; name: string; base: string; css: string };
type State = { active: string; themes: Theme[] };

const BUILT_IN = [{ id: "classic", name: "Classic book" }, { id: "painted", name: "Painted frontispiece" }, { id: "paper", name: "Paper cut" }, { id: "space", name: "Dashboard tour" }, { id: "personal", name: "Personal Space" }];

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

  if (!state) return <><h1>Themes</h1>{error ? <ErrorNote text={error} /> : <Skeleton lines={5} />}</>;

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
      setError("Could not save. Check that each theme has a name and its CSS is under 50,000 characters. Paper cut and Personal Space also need the latest API deployed.");
    } finally { setSaving(false); }
  }
  const edit = (id: string, patch: Partial<Theme>) => setState({ ...state, themes: state.themes.map((t) => t.id === id ? { ...t, ...patch } : t) });
  const add = () => state.themes.length >= 10 ? setError("You can keep 10 custom themes. Delete one first.") : setState({ ...state, themes: [...state.themes, { id: `custom-${Date.now()}`, name: "New theme", base: "painted", css: "" }] });
  const remove = (id: string) => { if (window.confirm("Delete this theme?")) save({ active: state.active === id ? "classic" : state.active, themes: state.themes.filter((t) => t.id !== id) }); };

  return <section>
    <Head title="Themes" onAdd={add} />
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
    {state.themes.length > 0 && <div className="stack after">
      <h2>Custom themes</h2>
      {state.themes.map((t) => <fieldset className="theme-edit" key={t.id}>
        <Field id={`${t.id}-name`} label="Name" value={t.name} maxLength={60} onChange={(e) => edit(t.id, { name: e.target.value })} />
        <label className="field"><span>Layout</span><select value={t.base} onChange={(e) => edit(t.id, { base: e.target.value })}>{BUILT_IN.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label className="field"><span>CSS</span><textarea rows={10} value={t.css} onChange={(e) => edit(t.id, { css: e.target.value })} /></label>
        <div className="quick"><Button className="trash-clear" onClick={() => remove(t.id)}>Delete theme</Button></div>
      </fieldset>)}
      <div className="quick"><Button primary onClick={() => save(state)} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button></div>
    </div>}
  </section>;
}
