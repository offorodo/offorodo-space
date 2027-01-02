"use client";
import { useEffect, useState } from "react";
import type { Bookmark } from "@/lib/api/types";
import { FOLDER_NAME_MAX } from "@/lib/bookmarkFolders";
import { Modal } from "./library";
import { CardImage } from "./CardImage";

export function FolderCard({ name, items, picking, chosen, onOpen, onPick }: {
  name: string; items: Bookmark[]; picking: boolean; chosen: number; onOpen: () => void; onPick?: () => void;
}) {
  const size = `${items.length} ${items.length === 1 ? "bookmark" : "bookmarks"}`;
  const count = chosen ? `${chosen} of ${items.length} selected` : size;
  const all = chosen === items.length;
  // While picking, a tap selects the whole folder; "Open" picks single bookmarks inside it.
  return <li className="bm-card bm-folder" data-drag={`folder:${name}`} data-picked={all || undefined}
    onContextMenu={(e) => { if (onPick) { e.preventDefault(); if (!picking) onPick(); } }}>
    <button type="button" onClick={picking ? onPick : onOpen} aria-pressed={picking ? all : undefined} aria-haspopup={picking ? undefined : "dialog"} aria-label={`${picking ? "Select" : "Open"} folder ${name}, ${count}`}>
      <span className="bm-mosaic">{items.slice(0, 4).map((item) => <span key={item.id}><CardImage url={item.url} /></span>)}</span>
      <span className="bm-text"><strong>{name}</strong><span className="bm-source"><span>{count}</span></span></span>
    </button>
    {picking && <button type="button" className="bm-open" onClick={onOpen} aria-haspopup="dialog">Open</button>}
  </li>;
}

/** The folder's contents in a centred dialog. Its name is edited in place. */
export function FolderDialog({ name, readOnly, onRename, onClose, children }: {
  name: string; readOnly: boolean; onRename: (next: string) => void; onClose: () => void; children: React.ReactNode;
}) {
  const [draft, setDraft] = useState(name);
  useEffect(() => { setDraft(name); }, [name]);
  const rename = () => { const next = draft.trim(); if (next && next !== name) onRename(next); else setDraft(name); };
  // The app's Motion component animates a copy of every dialog that closes; the CSS shapes this one.
  const close = () => { rename(); onClose(); };
  return <Modal title={`Folder ${name}`} className="fold" scrimClass="fold-scrim" onClose={close}
    heading={<input aria-label="Folder name" value={draft} readOnly={readOnly} maxLength={FOLDER_NAME_MAX} enterKeyHint="done"
      onChange={(e) => setDraft(e.target.value)} onBlur={rename}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />}>
    {children}
  </Modal>;
}

type Preview = { id: string; title: string; tint: string };

export function NoteFolderCard({ name, notes, onOpen }: { name: string; notes: Preview[]; onOpen: () => void }) {
  const count = `${notes.length} ${notes.length === 1 ? "note" : "notes"}`;
  return <li className="note-card note-folder" data-drag={`folder:${name}`} data-size="m">
    <button type="button" className="note-main" onClick={onOpen} aria-haspopup="dialog" aria-label={`Open folder ${name}, ${count}`}>
      <span className="note-mosaic">{notes.slice(0, 4).map((n) => <span key={n.id} data-tint={n.tint}>{n.title}</span>)}</span>
      <strong>{name}</strong>
      <small className="note-date">{count}</small>
    </button>
  </li>;
}
