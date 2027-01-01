"use client";

import { useState, type ReactNode } from "react";
import { More } from "./icons";
import { toast } from "./toast";
import "./entries.css";

type Props = {
  title: string;
  /** Opens as a link when there is no `onOpen`. */
  href?: string;
  onOpen?: () => void;
  pressed?: boolean;
  selected?: boolean;
  lead?: ReactNode;
  kicker?: ReactNode;
  summary?: ReactNode;
  meta?: ReactNode;
  aside?: ReactNode;
  /** The actions behind the three dots. */
  children?: ReactNode;
};

/** One item in Projects, Bookmarks or Reading. Each list styles the same parts its own way. */
export function Entry({ title, href, onOpen, pressed, selected, lead, kicker, summary, meta, aside, children }: Props) {
  const body = <>
    {lead}
    <span className="entry-text">
      {kicker && <span className="entry-kicker">{kicker}</span>}
      <strong>{title}</strong>
      {summary && <span className="entry-summary">{summary}</span>}
      {meta && <span className="entry-meta">{meta}</span>}
    </span>
    {aside}
  </>;
  return <li className={selected ? "entry selected" : "entry"}>
    {onOpen ? <button type="button" className="entry-main" onClick={onOpen} aria-pressed={pressed}>{body}</button>
      : <a className="entry-main" href={href} target="_blank" rel="noopener noreferrer">{body}</a>}
    {children && <More>{children}</More>}
  </li>;
}

/** The site's own icon, with its initial when it has none. */
export function Favicon({ url, title }: { url: string; title: string }) {
  const [broken, setBroken] = useState(false);
  let src = "";
  try { const u = new URL(url); if (/^https?:$/.test(u.protocol)) src = `${u.origin}/favicon.ico`; } catch { /* not a link */ }
  return <span className="entry-icon" aria-hidden="true">
    {src && !broken ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : <b>{title.charAt(0).toUpperCase()}</b>}
  </span>;
}

/** A menu row that copies; the menu closes, so the result is announced in a toast. */
export function CopyItem({ text, label }: { text: string; label: string }) {
  return <button type="button" onClick={() => void navigator.clipboard.writeText(text).then(() => toast("Link copied"), () => toast("Copy failed"))}>{label}</button>;
}
