"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { ApiError, getApi } from "@/lib/api";
import { SYNC_EVERY, type Listing, type Resource, type Snapshot, type Snapshots } from "@/lib/infra/inventory";
import type { AccountInput } from "./AccountForm";

const PATH = "/api/v1/infrastructure/accounts";
export type Mode = "auto" | "refresh" | "full";
const QUERY: Record<Mode, string> = { auto: "", refresh: "?refresh=1", full: "?full=1" };

/** Each account loads on its own, so one slow or broken provider never hides the rest. */
export function useInventory() {
  const [listing, setListing] = useState<Listing | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshots>({});
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const run = useRef(0);
  const last = useRef(0);

  const loadAll = useCallback(async (next: Listing, mode: Mode = "auto") => {
    const current = ++run.current;
    last.current = Date.now();
    setListing(next); setSyncing(true);
    await Promise.all(next.accounts.map(async (a) => {
      let failure = "";
      let snapshot: Snapshot | undefined;
      try {
        snapshot = (await apiFetch<{ data: Snapshot }>(`${PATH}/${a.id}/inventory${QUERY[mode]}`, { timeoutMs: 45_000 })).data;
      } catch (e) { failure = (e as Error).message; }
      if (run.current !== current) return;
      // If our own API can't be reached, keep what is on screen and say why.
      setSnapshots((s) => ({ ...s, [a.id]: snapshot ?? {
        fetched_at: null, resources: [], warnings: [], ...s[a.id], state: "unavailable", message: failure,
      } }));
    }));
    if (run.current === current) setSyncing(false);
  }, []);

  /** Reads one account again, for example after an operation on it. */
  const reload = useCallback(async (accountId: string) => {
    try {
      const { data } = await apiFetch<{ data: Snapshot }>(`${PATH}/${accountId}/inventory`, { timeoutMs: 45_000 });
      setSnapshots((s) => ({ ...s, [accountId]: data }));
    } catch { /* the next sync tries again */ }
  }, []);

  const load = useCallback(async (mode: Mode = "auto") => {
    setError("");
    try { await loadAll((await apiFetch<{ data: Listing }>(PATH)).data, mode); }
    catch (e) {
      setError(e instanceof ApiError && e.kind === "not_implemented"
        ? "The API Worker doesn’t have the Control Center yet. Apply migrations 0010 and 0011, then deploy the Worker."
        : `Could not load your accounts. ${(e as Error).message}`);
    }
  }, [loadAll]);

  useEffect(() => {
    const counter = run;
    void load();
    // Sync every five minutes while the page is visible, and on return if one is overdue.
    const tick = () => { if (!document.hidden && Date.now() - last.current >= SYNC_EVERY - 1000) void load(); };
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      counter.current++; // drop answers that arrive after leaving
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  async function write(method: "POST" | "PATCH" | "DELETE", path: string, body?: AccountInput) {
    const { csrf_token } = await getApi().getSession();
    const result = await apiFetch<{ data: Listing }>(`${PATH}${path}`, { method, headers: { "X-CSRF-Token": csrf_token }, body });
    void loadAll(result.data);
  }

  const readMetrics = useCallback(async (accountId: string, resourceId: string) => {
    const { data } = await apiFetch<{ data: Resource }>(`${PATH}/${accountId}/metrics?resource=${encodeURIComponent(resourceId)}`, { timeoutMs: 30_000 });
    setSnapshots((s) => {
      const snapshot = s[accountId];
      return snapshot ? { ...s, [accountId]: { ...snapshot, resources: snapshot.resources.map((r) => r.id === resourceId ? data : r) } } : s;
    });
  }, []);

  return {
    listing, snapshots, error, syncing, readMetrics, reload,
    refresh: () => load("refresh"),
    rescan: () => load("full"),
    save: (input: AccountInput, id?: string) => write(id ? "PATCH" : "POST", id ? `/${id}` : "", input),
    remove: (id: string) => write("DELETE", `/${id}`),
  };
}
