"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Project } from "@/lib/api/types";

const EMBED_PREFIX = "https://embed.offorodo.invalid/substack?code=";

function decodeSubstackEmbed(value: string): string | null {
  if (!value.startsWith(EMBED_PREFIX)) return null;
  try {
    const encoded = new URL(value).searchParams.get("code");
    if (!encoded) return null;
    const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function substackDocument(source: string): string | null {
  if (typeof DOMParser === "undefined") return null;
  const parsed = new DOMParser().parseFromString(source, "text/html");
  const embed = parsed.querySelector(".substack-post-embed");
  const link = embed?.querySelector('a[href]');
  if (!embed || !link) return null;

  let postUrl: URL;
  try {
    postUrl = new URL(link.getAttribute("href") ?? "");
  } catch {
    return null;
  }
  if (postUrl.protocol !== "https:" || !["substack.com", "www.substack.com"].includes(postUrl.hostname)) return null;

  const paragraphs = [...embed.querySelectorAll("p")].map((p) => {
    const text = p.textContent?.trim() ?? "";
    return text ? `<p>${escapeHtml(text).replace(/\r?\n/g, "<br>")}</p>` : "";
  }).filter(Boolean).join("\n");
  const href = escapeHtml(postUrl.href);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    *{box-sizing:border-box}body{margin:0;padding:18px;background:transparent;color:CanvasText;font:16px/1.65 system-ui,sans-serif}
    .substack-post-embed{max-width:720px;margin:0 auto;padding:22px 24px;border:1px solid color-mix(in srgb,CanvasText 16%,transparent);border-radius:14px;background:Canvas}
    p{margin:0 0 14px;white-space:normal}p:last-of-type{margin-bottom:18px}a{color:LinkText;text-decoration:underline}
  </style></head><body><div class="substack-post-embed">${paragraphs}<a data-comment-link href="${href}">Read on Substack</a></div>
  <script async src="https://substack.com/embedjs/embed.js" charset="utf-8"><\/script></body></html>`;
}

function substackPostUrl(source: string): string {
  if (typeof DOMParser === "undefined") return "https://substack.com";
  const parsed = new DOMParser().parseFromString(source, "text/html");
  const href = parsed.querySelector(".substack-post-embed a[href]")?.getAttribute("href") ?? "";
  try {
    const url = new URL(href);
    return url.protocol === "https:" && ["substack.com", "www.substack.com"].includes(url.hostname) ? url.href : "https://substack.com";
  } catch { return "https://substack.com"; }
}

function inspectUrl(value: string) {
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    const local = host === "localhost"
      || host.endsWith(".localhost")
      || host === "[::1]"
      || /^127(?:\.\d{1,3}){3}$/.test(host)
      || /^10(?:\.\d{1,3}){3}$/.test(host)
      || /^192\.168(?:\.\d{1,3}){2}$/.test(host)
      || /^172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}$/.test(host)
      || /^169\.254(?:\.\d{1,3}){2}$/.test(host);
    return { parsed, local };
  } catch {
    return null;
  }
}

/** Opens websites and safely renders supported third-party embed snippets. */
export function ProjectViewer({ project }: { project: Project }) {
  const { url, title } = project;
  const [reload, setReload] = useState(0);
  const [sameOrigin, setSameOrigin] = useState<boolean | null>(null);
  const embedSource = useMemo(() => decodeSubstackEmbed(url), [url]);
  const embedDocument = useMemo(() => embedSource ? substackDocument(embedSource) : null, [embedSource]);
  const target = useMemo(() => embedSource ? null : inspectUrl(url), [url, embedSource]);

  useEffect(() => {
    if (!target) {
      setSameOrigin(false);
      return;
    }
    setSameOrigin(target.parsed.origin === window.location.origin);
    if (target.parsed.hostname.toLowerCase() === "papyra-production.up.railway.app") {
      window.location.replace(target.parsed.href);
    }
  }, [url, target]);

  const sandbox = sameOrigin
    ? "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
    : "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";
  const goFullPage = () => { if (target) window.location.assign(target.parsed.href); };

  return (
    <section className="viewer" aria-label={`Project: ${title}`}>
      <div className="viewer-bar">
        <Link className="btn" href="/projects">← Projects</Link>
        <strong title={title}>{title}</strong>
        <button type="button" className="btn" onClick={() => setReload((value) => value + 1)}>Reload</button>
        {target && <a className="btn" href={target.parsed.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title} in a new full-page tab`}>Open full screen ↗</a>}
        {embedSource && <a className="btn" href={substackPostUrl(embedSource)} target="_blank" rel="noopener noreferrer">Open on Substack ↗</a>}
      </div>
      {embedSource ? (
        embedDocument ? <iframe key={reload} title={title} srcDoc={embedDocument} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="strict-origin-when-cross-origin" /> :
          <p className="viewer-note" role="alert">This Substack embed snippet could not be read. Edit the project and paste the original embed code again.</p>
      ) : !target ? (
        <p className="viewer-note" role="alert">Enter a valid HTTP or HTTPS website address or a supported embed snippet.</p>
      ) : sameOrigin === null ? (
        <div className="viewer-loading" role="status">Opening website…</div>
      ) : (
        <>
          {target.local && <p className="viewer-hint">Local address: this opens on the device or network where your browser is running. Make sure the local website is running.</p>}
          <iframe key={`${target.parsed.href}:${reload}`} src={target.parsed.href} title={title} referrerPolicy="no-referrer" allow="clipboard-write; fullscreen" sandbox={sandbox} onError={goFullPage} />
          <p className="viewer-hint">Some websites block embedding. Use Open full screen when a site refuses to load here.</p>
        </>
      )}
    </section>
  );
}
