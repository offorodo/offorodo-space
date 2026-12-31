import { useEffect, useRef, useState, type RefObject } from "react";
import { linkAddress, siteName, URL_IN_TEXT } from "@/lib/noteLinks";

type At = { x: number; y: number };
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const elementAt = (node: Node | null) => node instanceof Element ? node : node?.parentElement ?? null;

/** What the editor shows around the text: pressed toolbar buttons, the selection bar, the link card and checklists. */
export function useNoteEditing(dialog: RefObject<HTMLElement | null>, body: RefObject<HTMLDivElement | null>, edited: () => void) {
  const [active, setActive] = useState<string[]>([]);
  const [bar, setBar] = useState<(At & { below: boolean }) | null>(null);
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState<(At & { href: string }) | null>(null);
  const hide = useRef(0);

  /** A point on screen, measured inside the dialog and kept clear of its sides. */
  function place(rect: DOMRect, y: number): At {
    const box = dialog.current!.getBoundingClientRect();
    return { x: Math.min(Math.max(rect.left + rect.width / 2 - box.left, 120), box.width - 120), y: y - box.top };
  }
  function read() {
    const selection = window.getSelection(), root = body.current;
    if (!root || !selection?.rangeCount || !root.contains(selection.anchorNode)) { setActive([]); setBar(null); return; }
    const at = elementAt(selection.anchorNode)!;
    const inside = (tag: string) => { const found = at.closest(tag); return !!found && root.contains(found); };
    const on: string[] = [];
    if (document.queryCommandState("bold") && !inside("h1,h2,h3")) on.push("Bold");
    if (document.queryCommandState("italic")) on.push("Italic");
    if (inside("a")) on.push("Link");
    if (inside("blockquote")) on.push("Quote");
    if (inside("h1")) on.push("Heading");
    else if (inside("h2")) on.push("Subheading");
    else if (inside("li[data-checked]")) on.push("Checklist");
    else if (inside("ul")) on.push("Bulleted list");
    else if (inside("ol")) on.push("Numbered list");
    else if (!inside("blockquote,pre,h3")) on.push("Normal text");
    setActive(on);
    if (selection.isCollapsed || !selection.toString().trim()) { setBar(null); setCopied(false); return; }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    // Near the top of the text the bar goes underneath, so it never covers the toolbar.
    const below = rect.top - root.parentElement!.getBoundingClientRect().top < 48;
    setBar({ ...place(rect, below ? rect.bottom : rect.top), below });
  }
  useEffect(() => {
    const flash = () => { if (body.current?.contains(window.getSelection()?.anchorNode ?? null)) setCopied(true); };
    document.addEventListener("selectionchange", read);
    document.addEventListener("copy", flash);
    return () => { document.removeEventListener("selectionchange", read); document.removeEventListener("copy", flash); clearTimeout(hide.current); };
  }, []);

  const items = () => {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return [];
    const range = selection.getRangeAt(0);
    return Array.from(body.current!.querySelectorAll("li")).filter((li) => range.intersectsNode(li));
  };
  function checklist() {
    body.current!.focus();
    if (!items().length) document.execCommand("insertUnorderedList");
    const chosen = items(), off = chosen.every((li) => li.hasAttribute("data-checked"));
    for (const li of chosen) {
      if (off) li.removeAttribute("data-checked");
      else if (!li.hasAttribute("data-checked")) li.setAttribute("data-checked", "false");
    }
    edited(); read();
  }
  const tick = (li: Element) => { li.setAttribute("data-checked", String(li.getAttribute("data-checked") !== "true")); edited(); };

  function paste(text: string) {
    const selection = window.getSelection();
    const code = !!elementAt(selection?.anchorNode ?? null)?.closest("pre,code");
    const parts = code ? [text] : text.split(URL_IN_TEXT);
    // Pasting an address over selected words turns those words into the link.
    if (!code && selection && !selection.isCollapsed && parts.length === 3 && !parts[0]!.trim() && !parts[2]!.trim()) {
      const href = linkAddress(parts[1]!);
      if (href) return void document.execCommand("createLink", false, href);
    }
    parts.forEach((part, i) => {
      if (!part) return;
      const href = i % 2 ? linkAddress(part) : "";
      if (href) document.execCommand("insertHTML", false, `<a href="${escape(href)}">${escape(siteName(href))}</a>`);
      else document.execCommand("insertText", false, part);
    });
  }

  const keepLink = () => clearTimeout(hide.current);
  const leaveLink = () => { keepLink(); hide.current = window.setTimeout(() => setLink(null), 250); };
  function showLink(target: EventTarget) {
    const anchor = (target as Element).closest?.("a");
    const href = anchor?.getAttribute("href");
    if (!anchor || !href) return;
    keepLink();
    const rect = anchor.getBoundingClientRect();
    setLink({ href, ...place(rect, rect.bottom) });
  }
  const open = (href: string) => { if (/^(https?:|mailto:)/i.test(href)) window.open(href, "_blank", "noopener,noreferrer"); };
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  }

  return { active, bar, link, copied, setCopied, setBar, setLink, checklist, tick, paste, showLink, keepLink, leaveLink, open, copy, read };
}
