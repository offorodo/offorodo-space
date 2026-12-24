import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/** Server-only helpers for reading another site's Open Graph details. */
const PRIVATE = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|22[4-9]\.|2[345]\d\.|::|f[cd]|fe[89ab]|ff)/i;

export async function safe(url: URL) {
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

function icon(html: string, base: URL) {
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel=["'](?:shortcut )?icon["']/i.test(tag)) continue;
    const href = tag.match(/\bhref=(["'])([\s\S]*?)\1/i)?.[2];
    if (href) return absolute(decode(href), base);
  }
  return new URL("/favicon.ico", base).href;
}

function absolute(value: string, base: URL) {
  try { return value ? new URL(value, base).href : ""; } catch { return ""; }
}

export type PageMeta = { title: string; description: string; image: string; favicon: string; frameable: boolean };

/** Follows redirects, refusing private addresses at every hop. Null when the page cannot be read. */
export async function readPage(target: string, timeout: number): Promise<PageMeta | null> {
  try {
    let url = new URL(target);
    const signal = AbortSignal.timeout(timeout);
    for (let hop = 0; hop < 4; hop++) {
      if (!(await safe(url))) break;
      const res = await fetch(url, { redirect: "manual", signal, cache: "no-store", headers: { accept: "text/html", "user-agent": "OfforodoSpace-LinkPreview" } });
      const next = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && next) { url = new URL(next, url); continue; }
      if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) break;
      const html = await head(res);
      return {
        title: (meta(html, "og:title") || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") || url.hostname).slice(0, 160),
        description: (meta(html, "og:description") || meta(html, "description")).slice(0, 2000),
        image: absolute(meta(html, "og:image") || meta(html, "twitter:image"), url),
        favicon: icon(html, url),
        frameable: url.protocol === "https:" && !res.headers.has("x-frame-options")
          && !/frame-ancestors(?!\s+\*\s*(;|,|$))/i.test(res.headers.get("content-security-policy") ?? ""),
      };
    }
  } catch { /* unreachable or invalid link */ }
  return null;
}
