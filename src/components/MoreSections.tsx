"use client";
import type { Extras, TimelineRow } from "@/lib/api/types";

/** Editor for the smaller homepage sections. Saved with the rest of the homepage. */
export function MoreSections({ value, onChange }: { value: Extras; onChange: (next: Extras) => void }) {
  const set = (patch: Partial<Extras>) => onChange({ ...value, ...patch });
  const rows = value.timeline ?? [];
  const row = (i: number, patch: Partial<TimelineRow>) => set({ timeline: rows.map((r, j) => j === i ? { ...r, ...patch } : r) });
  const swap = (i: number, j: number) => { const next = [...rows]; [next[i], next[j]] = [next[j], next[i]]; set({ timeline: next }); };
  return <>
    <p className="muted">Empty sections stay off the page. Set their order in Layout, then press Publish.</p>
    <label className="field"><span>Now: what you are working on or reading</span><textarea rows={3} maxLength={600} value={value.now ?? ""} onChange={(e) => set({ now: e.target.value })} /></label>
    <label className="field"><span>Quote</span><textarea rows={2} maxLength={400} value={value.quote ?? ""} onChange={(e) => set({ quote: e.target.value })} /></label>
    <label className="field"><span>Quote by</span><input maxLength={120} value={value.quote_by ?? ""} onChange={(e) => set({ quote_by: e.target.value })} /></label>
    <label className="field"><span>Interests, one per line</span><textarea rows={4} value={(value.interests ?? []).join("\n")} onChange={(e) => set({ interests: e.target.value.split("\n").slice(0, 40) })} /></label>
    <h3>Timeline</h3>
    {rows.map((r, i) => <div className="block" key={r.id}>
      <input aria-label="When" placeholder="When, e.g. 2026" maxLength={40} value={r.when} onChange={(e) => row(i, { when: e.target.value })} />
      <input aria-label="Title" placeholder="What happened" maxLength={120} value={r.title} onChange={(e) => row(i, { title: e.target.value })} />
      <input aria-label="Note" placeholder="A line about it (optional)" maxLength={300} value={r.note} onChange={(e) => row(i, { note: e.target.value })} />
      <span className="inline-actions">
        <button type="button" className="mini" disabled={i === 0} onClick={() => swap(i, i - 1)} aria-label="Move up">↑</button>
        <button type="button" className="mini" disabled={i === rows.length - 1} onClick={() => swap(i, i + 1)} aria-label="Move down">↓</button>
        <button type="button" className="mini" onClick={() => set({ timeline: rows.filter((_, j) => j !== i) })}>Remove</button>
      </span>
    </div>)}
    <button type="button" className="btn" disabled={rows.length >= 30} onClick={() => set({ timeline: [...rows, { id: `tml_${crypto.randomUUID()}`, when: "", title: "", note: "" }] })}>Add moment</button>
    <h3>Say hello</h3>
    <label className="field"><span>Message</span><textarea rows={2} maxLength={300} value={value.contact ?? ""} onChange={(e) => set({ contact: e.target.value })} /></label>
    <label className="field"><span>Public email (anyone can see it)</span><input type="email" maxLength={200} value={value.email ?? ""} onChange={(e) => set({ email: e.target.value })} /></label>
  </>;
}
