"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Project } from "@/lib/api/types";

/** Opens a saved project in the dashboard without replacing its navigation. */
export function ProjectViewer({ project }: { project: Project }) {
  const { url, title } = project;
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [reload, setReload] = useState(0);
  const [sameOrigin, setSameOrigin] = useState(false);

  const safeUrl = (() => {
    try {
      const parsed = new URL(url);
      return (parsed.protocol === "http:" || parsed.protocol === "https:") && !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    if (!safeUrl) return;
    const controller = new AbortController();
    setBlocked(null);
    setSameOrigin(false);
    try { setSameOrigin(new URL(url).origin === window.location.origin); } catch { /* invalid URL is handled below */ }

    fetch(`/link-preview?url=${encodeURIComponent(url)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          // A failed preflight is inconclusive; let the browser make the final decision.
          setBlocked(false);
          return;
        }
        const result = (await response.json()) as { frameable?: boolean };
        setBlocked(result.frameable === false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setBlocked(false);
      });

    return () => controller.abort();
  }, [url, safeUrl]);

  const sandbox = sameOrigin
    ? "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
    : "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";

  return (
    <section className="viewer" aria-label={`Project: ${title}`}>
      <div className="viewer-bar">
        <Link className="btn" href="/projects">← Projects</Link>
        <strong title={title}>{title}</strong>
        <button type="button" className="btn" onClick={() => setReload((value) => value + 1)}>Reload</button>
        {safeUrl && <a className="btn" href={url} target="_blank" rel="noopener noreferrer">New tab ↗</a>}
      </div>
      {!safeUrl ? (
        <p className="viewer-note" role="alert">This project does not have a valid HTTP or HTTPS link.</p>
      ) : blocked === null ? (
        <div className="viewer-loading" role="status">Checking whether this site can be embedded…</div>
      ) : blocked ? (
        <p className="viewer-note" role="status">This site does not allow embedding. Use “New tab” to open it.</p>
      ) : (
        <iframe
          key={`${url}:${reload}`}
          src={url}
          title={title}
          referrerPolicy="no-referrer"
          allow="clipboard-write; fullscreen"
          sandbox={sandbox}
        />
      )}
    </section>
  );
}
