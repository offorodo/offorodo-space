"use client";
import { useEffect } from "react";

/**
 * Gives dialogs, sheets and toasts an exit animation. React removes them at once, so a
 * non-interactive copy is animated out in their place.
 */
export function Motion() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const watch = new MutationObserver((records) => {
      for (const r of records) for (const node of r.removedNodes) {
        if (!(node instanceof HTMLElement) || !node.matches(".scrim, .toast") || node.dataset.ghost || !(r.target as Node).isConnected) continue;
        const ghost = node.cloneNode(true) as HTMLElement;
        ghost.dataset.ghost = "1";
        ghost.inert = true;
        ghost.setAttribute("aria-hidden", "true");
        ghost.querySelectorAll("iframe, video, audio").forEach((n) => n.remove());
        ghost.querySelectorAll("[id], [role]").forEach((n) => { n.removeAttribute("id"); n.removeAttribute("role"); });
        const typed = node.querySelectorAll("textarea");
        ghost.querySelectorAll("textarea").forEach((n, i) => { n.value = typed[i]!.value; });
        r.target.appendChild(ghost);
        // A copy starts scrolled to the top; put it where the reader was.
        ghost.querySelectorAll<HTMLElement>("[data-scroll]").forEach((n) => { n.scrollTop = Number(n.dataset.scroll); });
        setTimeout(() => ghost.remove(), 260);
      }
    });
    watch.observe(document.body, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  return null;
}
