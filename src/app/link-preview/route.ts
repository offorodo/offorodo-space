import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const runtime = "nodejs";

const PRIVATE = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|192\.0\.0\.|198\.1[89]\.|22[4-9]\.|2[345]\d\.|::|64:ff9b:|2002:|f[cd]|fe[89ab]|ff)/i;

async function safe(url: URL) {
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password || isIP(url.hostname) || url.hostname.startsWith("[")) return false;
  const found = await lookup(url.hostname, { all: true });
  return found.length > 0 && found.every((a) => !PRIVATE.test(a.address));
}

async function head(res: Response) {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "", size = 0;
  while (size < 512_000) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    html += decoder.decode(value, { stream: true });
    if (html.includes("</head>")) break;
  }
  await reader.cancel();
  return html;
}

const decode = (s: string) => s.replace(/&(amp|quot|#39|#x27|lt|gt);/g, (_, e: string) => ({ amp: "&", quot: '"', "#39": "'", "#x27": "'", lt: "<", gt: ">" })[e] ?? "").trim();

function meta(html: string, name: string) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!new RegExp(`(?:property|name)=["']${name}["']`, "i").test(tag)) continue;
    const content = tag.match(/content=(["'])([\s\S]*?)\1/i)?.[2];
    if (content) return decode(content);
  }
  return "";
}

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
