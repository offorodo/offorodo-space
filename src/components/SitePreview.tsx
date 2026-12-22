"use client";
import { useState } from "react";
import { Modal } from "./library";

/** Live embed of a project site. Many sites refuse to be framed, so the new-tab link is always shown. */
export function SitePreview({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  const [mode, setMode] = useState<"desktop" | "mobile">("desktop");
  const safe = /^https?:\/\//i.test(url);
  return <Modal title={title} onClose={onClose}>
    <div className="preview-bar">
      <div className="segments" role="group" aria-label="Preview width">
        {(["desktop", "mobile"] as const).map((m) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "desktop" ? "Desktop" : "Mobile"}</button>)}
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer">Open in new tab ↗</a>
    </div>
    <div className={`frame ${mode}`}>
      {safe && <iframe src={url} title={`Preview of ${title}`} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" loading="lazy" />}
    </div>
    <p className="muted">If this stays blank, the site does not allow embedding.</p>
  </Modal>;
}
