"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { getApi } from "@/lib/api";
import { isRunning, merge, type Operation, type Request } from "@/lib/infra/operations";

const PATH = "/api/v1/infrastructure/operations";
const POLL = 4_000;

/** The operation log. Running entries are polled until the provider answers. */
export function useOperations(onFinished?: (accountId: string) => void) {
  const [operations, setOperations] = useState<Operation[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef<Operation[]>([]);
  const finished = useRef(onFinished);
  useEffect(() => { finished.current = onFinished; });

  const apply = useCallback((next: Operation[]) => {
    const done = next.filter((o) => !isRunning(o) && current.current.some((old) => old.id === o.id && isRunning(old)));
    current.current = merge(current.current, next);
    setOperations(current.current);
    for (const id of new Set(done.map((o) => o.account_id))) finished.current?.(id);
  }, []);

  const load = useCallback(async () => {
    setRefreshing(true);
    try { apply((await apiFetch<{ data: Operation[] }>(PATH)).data); setError(""); }
    catch (e) { setError(`Could not load the operation log. ${(e as Error).message}`); }
    finally { setLoaded(true); setRefreshing(false); }
  }, [apply]);
  useEffect(() => { void load(); }, [load]);

  const running = operations.some(isRunning);
  useEffect(() => {
    if (!running) return;
    let busy = false;
    const timer = window.setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      for (const o of current.current.filter(isRunning)) {
        try { apply([(await apiFetch<{ data: Operation }>(`${PATH}/${o.id}`, { timeoutMs: 30_000 })).data]); }
        catch { /* try again on the next tick */ }
      }
      busy = false;
    }, POLL);
    return () => window.clearInterval(timer);
  }, [running, apply]);

  async function start(request: Request): Promise<Operation> {
    const { csrf_token } = await getApi().getSession();
    try {
      const { data } = await apiFetch<{ data: Operation }>(PATH, { method: "POST", headers: { "X-CSRF-Token": csrf_token }, body: request, timeoutMs: 45_000 });
      apply([data]);
      if (!isRunning(data)) finished.current?.(data.account_id);
      return data;
    } catch (e) {
      void load(); // The request may have been recorded even though the answer was lost.
      throw e;
    }
  }

  return { operations, error, loaded, refreshing, refresh: load, start };
}
