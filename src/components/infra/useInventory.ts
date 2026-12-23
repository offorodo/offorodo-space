"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { ApiError, getApi } from "@/lib/api";
import type { Listing, Snapshot, Snapshots } from "@/lib/infra/inventory";
import type { AccountInput } from "./AccountForm";

const PATH = "/api/v1/infrastructure/accounts";

/** Each account loads on its own, so one slow or broken provider never hides the rest. */
export function useInventory() {
  const [listing, setListing] = useState<Listing | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshots>({});
  const [error, setError] = useState("");
  const run = useRef(0);

  const loadAll = useCallback(async (next: Listing, refresh = false) => {
    const current = ++run.current;
    setListing(next); setSnapshots({});
    await Promise.all(next.accounts.map(async (a) => {
      let snapshot: Snapshot;
      try {
        snapshot = (await apiFetch<{ data: Snapshot }>(`${PATH}/${a.id}/inventory${refresh ? "?refresh=1" : ""}`, { timeoutMs: 45_000 })).data;
      } catch (e) {
        snapshot = { state: "unavailable", fetched_at: null, message: (e as Error).message, resources: [], warnings: [] };
      }
      if (run.current === current) setSnapshots((s) => ({ ...s, [a.id]: snapshot }));
    }));
  }, []);

  const load = useCallback(async (refresh = false) => {
    setError("");
    try { await loadAll((await apiFetch<{ data: Listing }>(PATH)).data, refresh); }
    catch (e) {
      setError(e instanceof ApiError && e.kind === "not_implemented"
        ? "The API Worker doesn’t have the Control Center yet. Apply migration 0010, then deploy the Worker."
        : `Could not load your accounts. ${(e as Error).message}`);
    }
  }, [loadAll]);

  useEffect(() => {
    const counter = run;
    void load();
    return () => { counter.current++; }; // drop answers that arrive after leaving
  }, [load]);

  async function write(method: "POST" | "PATCH" | "DELETE", path: string, body?: AccountInput) {
    const { csrf_token } = await getApi().getSession();
    const result = await apiFetch<{ data: Listing }>(`${PATH}${path}`, { method, headers: { "X-CSRF-Token": csrf_token }, body });
    void loadAll(result.data);
  }

  return {
    listing, snapshots, error,
    refresh: () => load(true),
    save: (input: AccountInput, id?: string) => write(id ? "PATCH" : "POST", id ? `/${id}` : "", input),
    remove: (id: string) => write("DELETE", `/${id}`),
  };
}
