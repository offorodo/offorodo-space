/** Server-side read of a public API resource; falls back to `empty` when the API is unreachable. */
export async function publicRead<T>(path: string, empty: T): Promise<T> {
  const origin = process.env.API_ORIGIN?.replace(/\/$/, "");
  if (!origin) return empty;
  try {
    const response = await fetch(`${origin}/api/v1/public/${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return empty;
    const payload = await response.json() as { data?: T };
    return payload.data ?? empty;
  } catch {
    return empty;
  }
}
