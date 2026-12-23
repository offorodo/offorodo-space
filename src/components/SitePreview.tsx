"use client";
import { useEffect, useState } from "react";
import { Modal } from "./library";
import { Shot } from "./Shot";

/** Live embed of a project site. Many sites refuse to be framed, so the new-tab link is always shown. */
export function SitePreview({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  const [mode, setMode] = useState<"desktop" | "mobile">("desktop");
  const safe = /^https?:\/\//i.test(url);
  // null while checking
  const [frameable, setFrameable] = useState<boolean | null>(null);
  useEffect(() => {
    const c = new AbortController();
    fetch(`/link-preview?url=${encodeURIComponent(url)}`, { signal: c.signal })
      .then(async (res) => setFrameable(res.ok && !!((await res.json()) as { frameable?: boolean }).frameable))
      .catch(() => { if (!c.signal.aborted) setFrameable(false); });
    return () => c.abort();
  }, [url]);
  return <Modal title={title} onClose={onClose}>
    <div className="preview-bar">
      <div className="segments" role="group" aria-label="Preview width">
        {(["desktop", "mobile"] as const).map((m) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "desktop" ? "Desktop" : "Mobile"}</button>)}
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer">Open in new tab ↗</a>
    </div>
    <div className={`frame ${mode}`}>
      {safe && frameable === false && <Shot url={url} fallback={<p className="muted">Preparing a screenshot…</p>} />}
      {safe && frameable && <iframe src={url} title={`Preview of ${title}`} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" loading="lazy" />}
    </div>
    <p className="muted">{frameable === false ? "This site can’t be embedded, so this is a screenshot." : ""}</p>
  </Modal>;
}
