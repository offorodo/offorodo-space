"use client";
import { useEffect, useRef, useState } from "react";
import type { Bookmark } from "@/lib/api/types";
import { FOLDER_NAME_MAX } from "@/lib/bookmarkFolders";
import { Modal, thumbnail } from "./library";
import { Shot } from "./Shot";

function Mini({ url }: { url: string }) {
  const [image, setImage] = useState("");
  useEffect(() => {
    let live = true;
    setImage("");
    void thumbnail(url).then((found) => { if (live) setImage(found.image ?? ""); });
    return () => { live = false; };
  }, [url]);
  let letter = "?";
  try { letter = new URL(url).hostname.replace(/^www\./, "").charAt(0).toUpperCase() || "?"; } catch { /* not a URL */ }
  return <span><Shot url={url} image={image} fallback={<b aria-hidden="true">{letter}</b>} /></span>;
}

export function FolderCard({ name, items, onOpen }: { name: string; items: Bookmark[]; onOpen: () => void }) {
  const count = `${items.length} ${items.length === 1 ? "bookmark" : "bookmarks"}`;
  return <li className="bm-card bm-folder" data-drag={`folder:${name}`}>
    <button type="button" onClick={onOpen} aria-haspopup="dialog" aria-label={`Open folder ${name}, ${count}`}>
      <span className="bm-mosaic">{items.slice(0, 4).map((item) => <Mini key={item.id} url={item.url} />)}</span>
      <span className="bm-text"><strong>{name}</strong><span className="bm-source"><span>{count}</span></span></span>
    </button>
  </li>;
}

/** The folder's contents in a centred dialog. Its name is edited in place. */
export function FolderDialog({ name, readOnly, onRename, onClose, children }: {
  name: string; readOnly: boolean; onRename: (next: string) => void; onClose: () => void; children: React.ReactNode;
}) {
  const [draft, setDraft] = useState(name);
  const [closing, setClosing] = useState(false);
  const timer = useRef(0);
  useEffect(() => { setDraft(name); }, [name]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const rename = () => { const next = draft.trim(); if (next && next !== name) onRename(next); else setDraft(name); };
  // Let the closing animation play before the dialog goes.
  const close = () => {
    rename();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return onClose();
    setClosing(true);
    timer.current = window.setTimeout(onClose, 200);
  };
  return <Modal title={`Folder ${name}`} className="fold" scrimClass={`fold-scrim${closing ? " closing" : ""}`} onClose={close}
    heading={<input aria-label="Folder name" value={draft} readOnly={readOnly} maxLength={FOLDER_NAME_MAX} enterKeyHint="done"
      onChange={(e) => setDraft(e.target.value)} onBlur={rename}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />}>
    {children}
  </Modal>;
}
