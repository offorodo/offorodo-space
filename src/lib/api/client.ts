import { ApiError } from "./types";

const TIMEOUT_MS = 10_000;

export function baseUrl(): string {
  return ""; // API requests stay same-origin; Next rewrites proxy them to the Worker.
}

/** Single place for base URL, cookie credentials, timeout, cancellation and error mapping. */
export async function apiFetch<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string>; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), init.timeoutMs ?? TIMEOUT_MS);
  const onAbort = () => timeout.abort();
  init.signal?.addEventListener("abort", onAbort);
  try {
    let res: Response;
    try {
      res = await fetch(`${baseUrl()}${path}`, {
        method: init.method ?? "GET",
        credentials: "include",
        headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers ?? {}) },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: timeout.signal,
      });
    } catch (e) {
      if (init.signal?.aborted) throw e;
      throw new ApiError("network", "Could not reach the server.");
    }
    if (res.status === 204) return undefined as T;
    if (res.ok) return (await res.json()) as T;
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    const msg = body?.error?.message ?? res.statusText;
    const code = body?.error?.code ?? "";
    if (typeof window !== "undefined" && (code === "csrf_failed" || (res.status === 401 && !path.startsWith("/api/v1/auth/")))) {
      window.dispatchEvent(new CustomEvent("auth-lost", { detail: res.status }));
    }
    if (res.status === 401) throw new ApiError("unauthorized", msg, 401, code);
    if (res.status === 501) throw new ApiError("not_implemented", msg, 501, code);
    throw new ApiError(res.status >= 500 ? "server" : "client", msg, res.status, code);
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", onAbort);
  }
}
