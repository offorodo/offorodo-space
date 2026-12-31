"use client";
import { useEffect } from "react";

/**
 * Gives dialogs, sheets and toasts an exit animation. React removes them at once, so a
 * non-interactive copy is animated out in their place.
 */
export function Motion() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Deleting: remember where each row is when a delete button is pressed. Whichever rows
    // then disappear are animated out from that spot, so a failed delete shows nothing.
    const ROWS = "li, article, tr, ul, ol, table, .tile, .item, .theme-card, .panel-card, .shelf";
    let seen = new Map<HTMLElement, DOMRect>(), until = 0;
    const arm = (e: Event) => {
      const button = (e.target as Element).closest?.("button");
      if (!button) return;
      const label = (button.getAttribute("aria-label") ?? button.title) || button.textContent?.trim() || "";
      if (!button.classList.contains("danger") && !/^(delete|remove|disconnect|move to trash|empty)|forever/i.test(label)) return;
      // Note cards have their own animation.
      seen = new Map(Array.from(document.querySelectorAll<HTMLElement>(`.shell :is(${ROWS}):not([data-note])`), (row) => [row, row.getBoundingClientRect()]));
      until = Date.now() + 8000;
    };
    const vanish = (row: HTMLElement, rect: DOMRect, parent: Node) => {
      const ghost = row.cloneNode(true) as HTMLElement;
      ghost.inert = true;
      ghost.setAttribute("aria-hidden", "true");
      Object.assign(ghost.style, { position: "fixed", left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: "0", pointerEvents: "none", zIndex: "900", animation: "none" });
      parent.appendChild(ghost);
      ghost.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .85 }], { duration: 260, easing: "ease-in", fill: "forwards" }).onfinish = () => ghost.remove();
    };
    document.addEventListener("click", arm, true);
    const watch = new MutationObserver((records) => {
      if (Date.now() < until) {
        let gone = false;
        for (const r of records) for (const node of r.removedNodes) {
          const rect = node instanceof HTMLElement && !node.isConnected ? seen.get(node) : undefined;
          if (rect && (r.target as Node).isConnected) { vanish(node as HTMLElement, rect, r.target); gone = true; }
        }
        if (gone) until = 0;
      }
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
    return () => { watch.disconnect(); document.removeEventListener("click", arm, true); };
  }, []);
  return null;
}
