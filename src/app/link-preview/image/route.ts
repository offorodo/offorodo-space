import { head, meta, safe } from "@/lib/linkPreviewServer";

export const runtime = "nodejs";

const MAX = 4_000_000; // Vercel limits a function's reply to 4.5 MB.

/** Fetches an address, checking every redirect against private networks. */
async function open(target: string, accept: string, signal: AbortSignal) {
  let url = new URL(target);
  for (let hop = 0; hop < 4; hop++) {
    if (!(await safe(url))) return null;
    const res = await fetch(url, { redirect: "manual", signal, cache: "no-store", headers: { accept, "user-agent": "OfforodoSpace-LinkPreview" } });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) { await res.body?.cancel(); url = new URL(next, url); continue; }
    return { res, url };
  }
  return null;
}

/** By content, not by the header. SVG is left out, since it can carry scripts. */
function typeOf(b: Uint8Array) {
  const at = (from: number, text: string) => [...text].every((c, i) => b[from + i] === c.charCodeAt(0));
  if (at(0, "\x89PNG")) return "image/png";
  if (at(0, "\xff\xd8\xff")) return "image/jpeg";
  if (at(0, "GIF8")) return "image/gif";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (at(4, "ftypavif")) return "image/avif";
  if (at(0, "\x00\x00\x01\x00")) return "image/x-icon";
  return "";
}

async function picture(target: string, signal: AbortSignal) {
  try {
    const found = await open(target, "image/*", signal);
    if (!found?.res.ok || !found.res.body) return null;
    const reader = found.res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(Buffer.concat(chunks));
    const type = typeOf(bytes);
    return type ? { bytes, type } : null;
  } catch { return null; }
}

/** Icons the page names, the large touch icon first. */
function icons(html: string) {
  const found: { href: string; rank: number }[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = tag.match(/\brel=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? "";
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (href && rel.includes("icon") && !rel.includes("mask")) found.push({ href, rank: rel.includes("apple-touch") ? 0 : 1 });
  }
  return found.sort((a, b) => a.rank - b.rank).map((x) => x.href).slice(0, 3);
}

/** One picture for a link: the chosen preview image, the page's share image, or its icon. */
export async function GET(request: Request) {
  // Signed-in only, with the same rule for guests as the link details.
  const api = process.env.API_ORIGIN?.replace(/\/$/, "");
  if (!api) return new Response(null, { status: 503 });
  const session = await fetch(`${api}/api/v1/auth/session`, { headers: { cookie: request.headers.get("cookie") ?? "" }, cache: "no-store" });
  if (!session.ok) return new Response(null, { status: 401 });
  const who = (await session.json()).data;
  if (who?.user?.role !== "owner" && !who?.guest?.sections?.some((s: string) => ["bookmarks", "projects", "reading"].includes(s))) return new Response(null, { status: 403 });

  const params = new URL(request.url).searchParams;
  const iconOnly = params.has("icon");
  const signal = AbortSignal.timeout(15000);
  const send = (found: { bytes: Uint8Array<ArrayBuffer>; type: string }, kind: "cover" | "icon") =>
    new Response(found.bytes, { headers: { "content-type": found.type, "x-image-kind": kind, "cache-control": "private, max-age=86400" } });

  try {
    const page = new URL(params.get("url") ?? "");
    const chosen = params.get("image");
    if (chosen && !iconOnly) {
      const found = await picture(chosen, signal);
      if (found) return send(found, "cover");
    }
    let html = "", base = page, unreachable = false;
    try {
      const opened = await open(page.href, "text/html", signal);
      if (opened) {
        base = opened.url;
        unreachable = opened.res.status >= 500 || opened.res.status === 429;
        if (opened.res.ok && opened.res.headers.get("content-type")?.includes("text/html")) html = await head(opened.res);
        else await opened.res.body?.cancel();
      }
    } catch { unreachable = true; }

    const share = meta(html, "og:image") || meta(html, "twitter:image");
    if (share && !iconOnly) {
      const found = await picture(new URL(share, base).href, signal);
      if (found) return send(found, "cover");
    }
    for (const href of [...icons(html), "/favicon.ico"]) {
      let address: string;
      try { address = new URL(href, base).href; } catch { continue; }
      const found = await picture(address, signal);
      if (found) return send(found, "icon");
    }
    // 404 is remembered by the device for a while; 502 is tried again on the next visit.
    return new Response(null, { status: unreachable || signal.aborted ? 502 : 404 });
  } catch { return new Response(null, { status: 404 }); }
}
