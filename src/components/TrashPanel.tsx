"use client";
import { useStored } from "./useStored";
import { useEffect, useState } from "react";
import { ApiError, getApi, type TrashItem } from "@/lib/api";
import { fmtWhen } from "@/lib/format";
import { Button, Notice, Skeleton, Empty } from "./ui";
import { toast } from "./toast";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function TrashPanel() {
  const [items, setItems] = useStored<TrashItem[] | null>("trash", null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [celebration, setCelebration] = useState<{ count: number; bytes: number } | null>(null);
  const keyOf = (i: TrashItem) => `${i.type}:${i.id}`;

  useEffect(() => {
    const c = new AbortController();
    getApi().getTrash(c.signal).then(setItems).catch(() => { if (!c.signal.aborted) { setItems((saved) => saved ?? []); setError("Could not load the trash."); } });
    return () => c.abort();
  }, []);

  async function clearTrash() {
    if (!items?.length || busy) return;
    setBusy(true); setError("");
    try {
      const result = await getApi().clearTrash();
      setItems([]); setPicked([]); setCelebration(result);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not clear the trash. Please try again."); }
    finally { setBusy(false); }
  }

  async function restore(chosen: TrashItem[]) {
    setBusy(true); setError("");
    const done: string[] = [];
    for (const item of chosen) {
      try { await getApi().restore(item.type, item.id); done.push(keyOf(item)); }
      catch (e) { setError(e instanceof ApiError ? `${item.title}: ${e.message}` : `Could not restore ${item.title}.`); }
    }
    setItems((current) => current?.filter((i) => !done.includes(keyOf(i))) ?? null);
    setPicked((current) => current.filter((k) => !done.includes(k)));
    if (done.length) toast(done.length === 1 ? "Restored" : `Restored ${done.length} items`);
    setBusy(false);
  }

  useEffect(() => {
    if (!celebration) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setCelebration(null); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [celebration]);
  return <section>
    <h1>Trash</h1>
    <p className="muted">Deleted items stay here until you restore them.</p>
    {error && <Notice>{error}</Notice>}
    {!items ? <Skeleton /> : !items.length ? !error && <Empty title="The trash is empty" hint="Anything you delete can be restored from here." /> : <>
      <div className="quick trash-toolbar">
        <span className="muted">{items.length} {items.length === 1 ? "item" : "items"} in Trash</span>
        <div className="trash-actions">
          <Button disabled={busy} onClick={() => setPicked(picked.length === items.length ? [] : items.map(keyOf))}>{picked.length === items.length ? "Clear selection" : "Select all"}</Button>
          <Button primary disabled={busy || !picked.length} onClick={() => void restore(items.filter((i) => picked.includes(keyOf(i))))}>Restore selected ({picked.length})</Button>
          <Button className="trash-clear" disabled={busy || !items.length} onClick={() => void clearTrash()}>{busy ? "Clearing…" : "Empty Trash"}</Button>
        </div>
      </div>
      <ul className="list">{items.map((i) => <li className="item" key={keyOf(i)}>
        <label className="pick"><input type="checkbox" checked={picked.includes(keyOf(i))} onChange={() => setPicked((p) => (p.includes(keyOf(i)) ? p.filter((k) => k !== keyOf(i)) : [...p, keyOf(i)]))} />
          <span><strong>{i.title}</strong><small className="muted">{i.type} · deleted {fmtWhen(i.deleted_at)}</small></span></label>
        <Button disabled={busy} onClick={() => void restore([i])}>Restore</Button>
      </li>)}</ul>
    </>}
    {celebration && <div className="trash-celebrate" role="dialog" aria-modal="true" aria-labelledby="trash-success-title">
      <div className="trash-success-card">
        <div className="trash-success-orbit" aria-hidden="true"><span className="trash-success-check">✓</span><i /><i /><i /><i /></div>
        <span className="trash-success-eyebrow">ALL CLEAN</span>
        <h2 id="trash-success-title">Trash cleared</h2>
        <p className="muted">You permanently removed {celebration.count} {celebration.count === 1 ? "item" : "items"}.</p>
        <div className="trash-reclaimed"><strong>{formatBytes(celebration.bytes)}</strong><span>Approx. data removed</span></div>
        <Button primary onClick={() => setCelebration(null)}>Done</Button>
      </div>
    </div>}
  </section>;
}
