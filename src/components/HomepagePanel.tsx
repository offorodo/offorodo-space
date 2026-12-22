"use client";
import { useEffect, useState } from "react";
import { getApi, type HomepageConfig } from "@/lib/api";
import { Notice, Skeleton } from "./ui";

const defaults: HomepageConfig = {
  title: "A place for things worth keeping",
  description: "Projects, notes, photographs and ideas, gathered with care.",
  show_projects: true,
  show_bookmarks: false,
  show_collections: false,
};

export function HomepagePanel() {
  const [config, setConfig] = useState<HomepageConfig>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getApi().getHomepageConfig(controller.signal)
      .then(setConfig)
      .catch(() => setError("Could not load homepage settings. Check that the API is deployed and the latest database migration is applied."))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setSaved(false);
    try {
      const result = await getApi().updateHomepageConfig(config);
      setConfig(result); setSaved(true);
    } catch {
      setError("Could not save homepage settings. Please try again.");
    } finally { setSaving(false); }
  }

  if (loading) return <><h1>Homepage</h1><Skeleton /></>;
  return <section className="panel">
    <h1>Public homepage</h1>
    <p className="muted">Choose the introduction and which library areas may appear on your public homepage. Private items remain private.</p>
    <form onSubmit={save} className="stack">
      <label className="field"><span>Headline</span><input value={config.title} maxLength={120} required onChange={(e) => setConfig({...config,title:e.target.value})} /></label>
      <label className="field"><span>Introduction</span><textarea value={config.description} maxLength={300} required rows={3} onChange={(e) => setConfig({...config,description:e.target.value})} /></label>
      <fieldset className="stack">
        <legend>Allow these areas to appear</legend>
        {([
          ["show_projects","Public projects"],
          ["show_bookmarks","Public bookmarks"],
          ["show_collections","Public collections"],
        ] as const).map(([key,label]) => <label key={key} className="check-row"><input type="checkbox" checked={config[key]} onChange={(e) => setConfig({...config,[key]:e.target.checked})} /><span>{label}</span></label>)}
      </fieldset>
      {error && <Notice>{error}</Notice>}
      {saved && <p role="status" className="muted">Homepage settings saved.</p>}
      <button className="button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save homepage"}</button>
    </form>
  </section>;
}
