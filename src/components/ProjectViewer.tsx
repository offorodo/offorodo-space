"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Project } from "@/lib/api/types";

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

/** Opens a saved website directly in the owner's browser, including localhost projects. */
export function ProjectViewer({ project }: { project: Project }) {
  const { url, title } = project;
  const [reload, setReload] = useState(0);
  const [sameOrigin, setSameOrigin] = useState<boolean | null>(null);
  const target = useMemo(() => inspectUrl(url), [url]);

  useEffect(() => {
    if (!target) {
      setSameOrigin(false);
      return;
    }
    setSameOrigin(target.parsed.origin === window.location.origin);
  }, [url]);

  const sandbox = sameOrigin
    ? "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
    : "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";

  return (
    <section className="viewer" aria-label={`Project: ${title}`}>
      <div className="viewer-bar">
        <Link className="btn" href="/projects">← Projects</Link>
        <strong title={title}>{title}</strong>
        <button type="button" className="btn" onClick={() => setReload((value) => value + 1)}>Reload</button>
        {target && <a className="btn" href={target.parsed.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title} in a new full-page tab`}>Open full screen ↗</a>}
      </div>
      {!target ? (
        <p className="viewer-note" role="alert">Enter a valid HTTP or HTTPS website address.</p>
      ) : sameOrigin === null ? (
        <div className="viewer-loading" role="status">Opening website…</div>
      ) : (
        <>
          {target.local && <p className="viewer-hint">Local address: this opens on the device or network where your browser is running. Make sure the local website is running.</p>}
          <iframe
            key={`${target.parsed.href}:${reload}`}
            src={target.parsed.href}
            title={title}
            referrerPolicy="no-referrer"
            allow="clipboard-write; fullscreen"
            sandbox={sandbox}
          />
          <p className="viewer-hint">If this website blocks embedding or appears blank, use “Open full screen” to launch it directly in a new tab without the Offorodo Space viewer frame.</p>
        </>
      )}
    </section>
  );
}
