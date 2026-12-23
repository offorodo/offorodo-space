"use client";
import { useEffect, useState } from "react";
import { ApiError, getApi, type TrashItem } from "@/lib/api";
import { fmtWhen } from "@/lib/format";
import { Button, Notice, Skeleton, Empty } from "./ui";
import { toast } from "./toast";

function formatBytes(bytes: number) {\n  if (bytes < 1024) return `${bytes} B`;\n  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;\n  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;\n  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;\n}\n\nexport function TrashPanel() {
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");\n  const [celebration, setCelebration] = useState<{ count: number; bytes: number } | null>(null);
  const keyOf = (i: TrashItem) => `${i.type}:${i.id}`;

  useEffect(() => {
    const c = new AbortController();
    getApi().getTrash(c.signal).then(setItems).catch(() => { if (!c.signal.aborted) { setItems([]); setError("Could not load the trash."); } });
    return () => c.abort();
  }, []);

  async function clearTrash() {\n    if (!items?.length || busy) return;\n    if (!window.confirm(`Permanently delete all ${items.length} items in Trash? This cannot be undone.`)) return;\n    setBusy(true); setError("");\n    try {\n      const result = await getApi().clearTrash();\n      setItems([]); setPicked([]); setCelebration(result);\n    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not clear the trash. Please try again."); }\n    finally { setBusy(false); }\n  }\n\n  async function restore(chosen: TrashItem[]) {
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

  return <section>
    <h1>Trash</h1>
    <p className="muted">Deleted items stay here until you restore them.</p>
    {error && <Notice>{error}</Notice>}
    {!items ? <Skeleton /> : !items.length ? !error && <Empty title="The trash is empty" hint="Anything you delete can be restored from here." /> : <>
      <div className="quick">
        <Button disabled={busy} onClick={() => setPicked(picked.length === items.length ? [] : items.map(keyOf))}>{picked.length === items.length ? "Clear selection" : "Select all"}</Button>
        <Button primary disabled={busy || !picked.length} onClick={() => void restore(items.filter((i) => picked.includes(keyOf(i))))}>Restore selected ({picked.length})</Button>
      </div>
      <ul className="list">{items.map((i) => <li className="item" key={keyOf(i)}>
        <label className="pick"><input type="checkbox" checked={picked.includes(keyOf(i))} onChange={() => setPicked((p) => (p.includes(keyOf(i)) ? p.filter((k) => k !== keyOf(i)) : [...p, keyOf(i)]))} />
          <span><strong>{i.title}</strong><small className="muted">{i.type} · deleted {fmtWhen(i.deleted_at)}</small></span></label>
        <Button disabled={busy} onClick={() => void restore([i])}>Restore</Button>
      </li>)}</ul>
    </>}
  </section>;
}
