"use client";
import { useEffect, useRef } from "react";

/** Where a dragged card was let go: beside a card, onto it, or out of the open folder. */
export type Drop = { from: string; to: string; place: "before" | "after" | "into" } | { from: string; place: "out" };

const HOLD_MS = 360;  // touch: a still finger this long picks the card up
const SLOP = 8;       // moving further first means the person is scrolling
const EDGE = 72;      // dragging this close to an edge scrolls

/** Drag and drop for cards marked `data-drag="<key>"`, by mouse, pen or finger. */
export function useDragArrange(enabled: boolean, onDrop: (drop: Drop) => void, onHold?: (key: string) => void) {
  const latest = useRef({ onDrop, onHold });
  latest.current = { onDrop, onHold };

  useEffect(() => {
    if (!enabled) return;
    let card: HTMLElement | null = null, ghost: HTMLElement | null = null, hinted: HTMLElement | null = null;
    let timer = 0, frame = 0, pointer = -1, x = 0, y = 0, startX = 0, startY = 0, grabX = 0, grabY = 0, drop: Drop | null = null, travelled = false;

    const hint = (next: HTMLElement | null, place = "") => {
      if (hinted && hinted !== next) delete hinted.dataset.drop;
      hinted = next;
      if (next) next.dataset.drop = place;
    };
    const aim = () => {
      const from = card!.dataset.drag!, folder = card!.closest<HTMLElement>("[data-folder-view]");
      const under = document.elementFromPoint(x, y);
      drop = null;
      if (folder && under && !folder.closest("[role=dialog]")!.contains(under)) { hint(null); drop = { from, place: "out" }; }
      else {
        const over = under?.closest<HTMLElement>("[data-drag]");
        if (!over || over === card || over.closest("[data-folder-view]") !== folder) hint(null);
        else {
          const box = over.getBoundingClientRect();
          // Cards as wide as their list are stacked, so before and after mean above and below.
          const rows = box.width > over.parentElement!.clientWidth * 0.6;
          over.dataset.axis = rows ? "y" : "x";
          const at = rows ? (y - box.top) / box.height : (x - box.left) / box.width;
          // The middle of a card makes or fills a folder; its sides reorder. Folders only reorder.
          const merge = !folder && !from.startsWith("folder:") && at > 0.22 && at < 0.78;
          const place = merge ? "into" : at < 0.5 ? "before" : "after";
          hint(over, place);
          drop = { from, to: over.dataset.drag!, place };
        }
      }
      ghost?.classList.toggle("out", drop?.place === "out");
    };
    const follow = () => { if (ghost) ghost.style.transform = `translate3d(${x - grabX}px,${y - grabY}px,0)`; };
    const scroll = () => {
      const panel = card?.closest<HTMLElement>("[data-folder-view]");
      const top = panel ? panel.getBoundingClientRect().top : 0;
      const bottom = panel ? panel.getBoundingClientRect().bottom : window.innerHeight;
      const speed = y < top + EDGE && y >= top - 8 ? -10 : y > bottom - EDGE && y <= bottom + 8 ? 10 : 0;
      if (speed) { if (panel) panel.scrollTop += speed; else window.scrollBy(0, speed); aim(); }
      frame = requestAnimationFrame(scroll);
    };
    const lift = () => {
      if (!card || ghost) return;
      const box = card.getBoundingClientRect();
      grabX = startX - box.left; grabY = startY - box.top;
      const list = document.createElement("ul");
      list.className = `${card.parentElement!.className} bm-ghost drag-ghost`;
      list.style.width = `${box.width}px`;
      const copy = card.cloneNode(true) as HTMLElement;
      copy.removeAttribute("data-note"); // note animations look cards up by it
      copy.style.gridRowEnd = "";
      list.append(copy);
      list.setAttribute("aria-hidden", "true");
      (document.querySelector(".shell") ?? document.body).append(list);
      ghost = list;
      card.classList.add("dragging");
      travelled = false;
      document.documentElement.classList.add("bm-dragging");
      getSelection()?.removeAllRanges();
      navigator.vibrate?.(12);
      follow();
      frame = requestAnimationFrame(scroll);
    };
    const end = (commit: boolean) => {
      clearTimeout(timer); cancelAnimationFrame(frame);
      const dragged = !!ghost, done = drop, key = card?.dataset.drag;
      ghost?.remove(); card?.classList.remove("dragging"); hint(null);
      document.documentElement.classList.remove("bm-dragging");
      ghost = card = null; drop = null; pointer = -1;
      if (!dragged) return;
      // The release that ends a drag must not open the link underneath.
      const swallow = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, true), 50);
      if (!commit) return;
      if (!travelled && key) latest.current.onHold?.(key); // held and let go without moving
      else if (done) latest.current.onDrop(done);
    };

    const down = (e: PointerEvent) => {
      const target = e.target as Element;
      if (pointer !== -1 || e.button !== 0 || !e.isPrimary || target.closest(".more, .note-foot")) return;
      card = target.closest<HTMLElement>("[data-drag]");
      if (!card) return;
      pointer = e.pointerId; x = startX = e.clientX; y = startY = e.clientY;
      if (e.pointerType !== "mouse") timer = window.setTimeout(lift, HOLD_MS);
    };
    const moved = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      x = e.clientX; y = e.clientY;
      if (!ghost) {
        if (Math.hypot(x - startX, y - startY) < SLOP) return;
        if (e.pointerType !== "mouse") return end(false); // a scroll, not a drag
        lift();
      }
      if (Math.hypot(x - startX, y - startY) >= SLOP) travelled = true;
      follow(); aim();
    };
    const up = (e: PointerEvent) => { if (e.pointerId === pointer) end(true); };
    const cancel = (e: PointerEvent) => { if (e.pointerId === pointer) end(false); };
    // Once a card is held, the finger drags it and the page stays put.
    const still = (e: TouchEvent) => { if (ghost) e.preventDefault(); };
    const menu = (e: Event) => { if (card) e.preventDefault(); };
    const native = (e: Event) => { if ((e.target as Element).closest?.("[data-drag]")) e.preventDefault(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && ghost) { e.stopImmediatePropagation(); end(false); } };

    document.addEventListener("pointerdown", down);
    document.addEventListener("pointermove", moved);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("touchmove", still, { passive: false });
    document.addEventListener("contextmenu", menu);
    document.addEventListener("dragstart", native);
    window.addEventListener("keydown", key, true);
    return () => {
      end(false);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointermove", moved);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
      document.removeEventListener("touchmove", still);
      document.removeEventListener("contextmenu", menu);
      document.removeEventListener("dragstart", native);
      window.removeEventListener("keydown", key, true);
    };
  }, [enabled]);
}
