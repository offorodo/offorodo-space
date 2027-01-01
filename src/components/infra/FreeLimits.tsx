"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";

type Item = { id: string; label: string; used: number | null; max: number; unit: string; resetsAt: string | null; note?: string };
type Account = { id: string; provider: string; label: string };
const STORE = "os.free.typed";
const NAMES: [string, string][] = [["render", "Render"], ["cloudflare", "Cloudflare"], ["vercel", "Vercel"], ["railway", "Railway"], ["deplexo", "Deplexo"]];
const show = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 2 });
const left = (ms: number) => ms <= 0 ? "now" : ms >= 86_400_000 ? `in ${Math.floor(ms / 86_400_000)}d ${Math.floor(ms / 3_600_000) % 24}h` : `in ${Math.floor(ms / 3_600_000)}h ${Math.floor(ms / 60_000) % 60}m`;

export function FreeLimits({ accounts }: { accounts: Account[] }) {
  const [items, setItems] = useState<Record<string, Item[] | string>>({});
  const [typed, setTyped] = useState<Record<string, { v: number; until: string | null }>>({});
  const [now, setNow] = useState(() => Date.now());
  const ids = accounts.map((a) => a.id).join();

  useEffect(() => {
    try { setTyped(JSON.parse(localStorage.getItem(STORE) ?? "{}")); } catch { /* start empty */ }
  }, []);
  useEffect(() => {
    let last = 0;
    const load = () => {
      setNow(Date.now());
      if (document.hidden || Date.now() - last < 300_000) return;
      last = Date.now();
      for (const id of ids.split(",").filter(Boolean)) {
        apiFetch<{ data: Item[] }>(`/api/v1/infrastructure/accounts/${id}/usage`, { timeoutMs: 45_000 })
          .then(({ data }) => setItems((s) => ({ ...s, [id]: data })), (e: Error) => setItems((s) => ({ ...s, [id]: e.message })));
      }
    };
    load();
    const t = window.setInterval(load, 30_000);
    return () => window.clearInterval(t);
  }, [ids]);

  function type(key: string, text: string, until: string | null) {
    const next = { ...typed };
    if (text === "") delete next[key]; else next[key] = { v: Number(text), until };
    setTyped(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* memory only */ }
  }

  return <section aria-label="Free plan limits">
    <h2>Free plan limits</h2>
    <div className="fl">{NAMES.flatMap(([provider, name]) => {
      const own = accounts.filter((a) => a.provider === provider);
      if (!own.length) return [<article key={provider}><h3>{name}</h3><p className="muted">Not connected</p></article>];
      return own.map((a) => {
        const got = items[a.id];
        return <article key={a.id}>
          <h3>{name}</h3>
          <p className="muted">{a.label}</p>
          {got === undefined ? <p className="muted">Reading…</p> : typeof got === "string" ? <p>{got}</p> : got.map((l) => {
            const key = `${a.id}.${l.id}`, mine = typed[key];
            const kept = mine && (!mine.until || Date.parse(mine.until) > now) ? mine.v : null;
            const used = l.used ?? kept;
            const pct = used === null || !l.max ? null : (used / l.max) * 100;
            const tone = (pct ?? 0) >= 90 ? "#d33c3c" : (pct ?? 0) >= 70 ? "#d98a00" : "#1f9d66";
            return <div className="fl-row" key={l.id}>
              <div className="fl-ring" style={{ background: `conic-gradient(${tone} ${Math.min(pct ?? 0, 100)}%, #8883 0)` }}>
                <span>{pct === null ? "–" : `${Math.round(pct)}%`}</span>
              </div>
              <div>
                <strong>{l.label}</strong>
                <small>{used === null ? "?" : show(used)}{l.max ? ` of ${show(l.max)}` : ""}{l.unit ? ` ${l.unit}` : ""}{l.used !== null ? ", live" : kept !== null ? ", typed" : ""}</small>
                <small className="muted">{l.resetsAt ? `${l.id.startsWith("db_") ? "Expires" : "Resets"} ${left(Date.parse(l.resetsAt) - now)}` : ""}{l.note ? ` ${l.note}` : ""}</small>
                {l.used === null && <input type="number" min="0" step="any" placeholder="Used" aria-label={`${name} ${l.label} used`} value={kept ?? ""} onChange={(e) => type(key, e.target.value, l.resetsAt)} />}
              </div>
            </div>;
          })}
        </article>;
      });
    })}</div>
  </section>;
}
