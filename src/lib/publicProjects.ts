export type PublicProject = { id: string; title: string; description: string; url: string };

/** Server-side read of the public list; the API never returns private projects here. */
export async function publicProjects(): Promise<PublicProject[]> {
  const api = process.env.API_ORIGIN?.replace(/\/$/, "");
  if (!api) return [];
  try {
    const res = await fetch(`${api}/api/v1/public/projects`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    return res.ok ? ((await res.json()) as { data?: PublicProject[] }).data ?? [] : [];
  } catch { return []; }
}
