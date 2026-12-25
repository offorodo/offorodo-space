"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { getApi } from "@/lib/api";
import { Notice, Skeleton } from "./ui";
import { toast } from "./toast";

type Theme = { id: string; name: string; base: string; css: string };
type State = { active: string; themes: Theme[] };

const BUILT_IN = [{ id: "classic", name: "Classic book" }, { id: "painted", name: "Painted frontispiece" }];

export function ThemesPanel() {
  const [state, setState] = useState<State | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ data: State }>("/api/v1/theme").then((r) => setState(r.data), () => setError("Could not load themes."));
  }, []);

  if (!state) return error ? <Notice>{error}</Notice> : <Skeleton />;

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

  return <div style={{ display: "grid", gap: 16, maxWidth: 720 }}>
    <h1>Themes</h1>
    {error && <Notice>{error}</Notice>}
    <fieldset disabled={saving} style={{ display: "grid", gap: 8 }}>
      <legend>Show on the homepage</legend>
      {[...BUILT_IN, ...state.themes].map((t) => <label key={t.id} style={{ display: "flex", gap: 8 }}>
        <input type="radio" name="theme" checked={state.active === t.id} onChange={() => save({ ...state, active: t.id })} />{t.name}
      </label>)}
    </fieldset>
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
