import { decode, head, meta, safe } from "@/lib/linkPreviewServer";

export const runtime = "nodejs";

/** For the owner's link check. Only a missing page or unknown host counts as broken. */
async function check(target: string): Promise<{ state: "ok" | "broken" | "unknown"; detail: string }> {
  try {
    let url = new URL(target);
    const signal = AbortSignal.timeout(8000);
    for (let hop = 0; hop < 5; hop++) {
      if (!(await safe(url))) return { state: "unknown", detail: "This address cannot be checked" };
      const res = await fetch(url, { redirect: "manual", signal, cache: "no-store", headers: { accept: "text/html,*/*", "user-agent": "OfforodoSpace-LinkPreview" } });
      await res.body?.cancel();
      const next = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && next) { url = new URL(next, url); continue; }
      if (res.ok) return { state: "ok", detail: "Reachable" };
      return { state: res.status === 404 || res.status === 410 ? "broken" : "unknown", detail: `The site answered ${res.status}` };
    }
    return { state: "unknown", detail: "Too many redirects" };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOTFOUND") return { state: "broken", detail: "The domain does not exist" };
    return { state: "unknown", detail: "No answer" };
  }
}

export async function GET(request: Request) {
  // Signed-in only, so this cannot be used as an open proxy.
  const api = process.env.API_ORIGIN?.replace(/\/$/, "");
  if (!api) return new Response(null, { status: 503 });
  const session = await fetch(`${api}/api/v1/auth/session`, { headers: { cookie: request.headers.get("cookie") ?? "" }, cache: "no-store" });
  if (!session.ok) return new Response(null, { status: 401 });

  const params = new URL(request.url).searchParams;
  // A guest gets previews only for sections that show links, and never the owner's link check.
  const who = (await session.json()).data;
  if (who?.user?.role !== "owner" && (params.has("check") || !who?.guest?.sections?.some((s: string) => ["bookmarks", "projects", "reading"].includes(s)))) return new Response(null, { status: 403 });
  if (params.has("check")) return Response.json(await check(params.get("url") ?? ""));

  try {
    let url = new URL(params.get("url") ?? "");
    const signal = AbortSignal.timeout(15000);
    for (let hop = 0; hop < 4; hop++) {
      if (!(await safe(url))) break;
      const res = await fetch(url, { redirect: "manual", signal, cache: "no-store", headers: { accept: "text/html", "user-agent": "OfforodoSpace-LinkPreview" } });
      const next = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && next) { url = new URL(next, url); continue; }
      if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) break;
      const html = await head(res);
      const image = meta(html, "og:image") || meta(html, "twitter:image");
      return Response.json({
        title: (meta(html, "og:title") || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") || url.hostname).slice(0, 160),
        description: (meta(html, "og:description") || meta(html, "description")).slice(0, 2000),
        image: image ? new URL(image, url).href : "",
        frameable: url.protocol === "https:" && !res.headers.has("x-frame-options")
          && !/frame-ancestors(?!\s+\*\s*(;|,|$))/i.test(res.headers.get("content-security-policy") ?? ""),
      });
    }
  } catch { /* unreachable or invalid link */ }
  return new Response(null, { status: 422 });
}
