"use client";
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";

/** Where a dragged card was let go: beside a card, onto it, or out of the open folder. */
export type Drop = { from: string; to: string; place: "before" | "after" | "into" } | { from: string; place: "out" };

const HOLD_MS = 360;  // touch: a still finger this long picks the card up
const SLOP = 8;       // moving further first means the person is scrolling
const EDGE = 72;      // dragging this close to an edge scrolls
const DWELL = 180;    // resting this long beside a card makes room there, so passing over one does not
const EASE = "cubic-bezier(.22,1,.36,1)";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const moving = (el: Element) => el.getAnimations().some((a) => a.id === "make-room" && a.playState === "running");

/** Puts the cards in this order with CSS alone (React still owns the DOM), sliding each to its new spot. */
function arrangeCards(cards: HTMLElement[], order: HTMLElement[] | null) {
  const from = cards.map((c) => c.getBoundingClientRect());
  for (const c of cards) { c.getAnimations().forEach((a) => a.id === "make-room" && a.cancel()); c.style.order = order ? String(order.indexOf(c)) : ""; }
  if (calm()) return;
  cards.forEach((c, i) => {
    const to = c.getBoundingClientRect(), dx = from[i]!.left - to.left, dy = from[i]!.top - to.top;
    if (dx || dy) c.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: 260, easing: EASE, id: "make-room" });
  });
}

/** Drag and drop for cards marked `data-drag="<key>"`, by mouse, pen or finger. */
export function useDragArrange(enabled: boolean, onDrop: (drop: Drop) => void, onHold?: (key: string) => void) {
  const latest = useRef({ onDrop, onHold });
  latest.current = { onDrop, onHold };

  useEffect(() => {
    if (!enabled) return;
    let card: HTMLElement | null = null, ghost: HTMLElement | null = null, hinted: HTMLElement | null = null;
    let timer = 0, frame = 0, pointer = -1, x = 0, y = 0, startX = 0, startY = 0, grabX = 0, grabY = 0, drop: Drop | null = null, travelled = false;
    // The cards as they were, the order being previewed, and a move waiting for the finger to rest.
    let cards: HTMLElement[] = [], order: HTMLElement[] = [], waiting: HTMLElement | null = null, dwell = 0;

    const hint = (next: HTMLElement | null, place = "") => {
      if (hinted && hinted !== next) delete hinted.dataset.drop;
      hinted = next;
      if (next) next.dataset.drop = place;
    };
    const forget = () => { clearTimeout(dwell); waiting = null; };
    /** The dragged card takes this card's place, and the rest make room. */
    const makeRoom = () => {
      const over = waiting;
      forget();
      if (!over || !card) return;
      const at = order.indexOf(over);
      order = order.filter((c) => c !== card);
      order.splice(at, 0, card);
      arrangeCards(cards, order);
    };
    const aim = () => {
      const from = card!.dataset.drag!, folder = card!.closest<HTMLElement>("[data-folder-view]");
      const under = document.elementFromPoint(x, y);
      drop = null;
      if (folder && under && !folder.closest("[role=dialog]")!.contains(under)) { forget(); hint(null); drop = { from, place: "out" }; }
      else {
        const over = under?.closest<HTMLElement>("[data-drag]");
        if (!over || over === card || !cards.includes(over)) { forget(); hint(null); }
        else if (!moving(over)) { // a card still sliding is not a target
          const box = over.getBoundingClientRect();
          // Cards as wide as their list are stacked, so the middle is judged top to bottom.
          const at = box.width > over.parentElement!.clientWidth * 0.6 ? (y - box.top) / box.height : (x - box.left) / box.width;
          // The middle of a card makes or fills a folder; anywhere else reorders.
          if (!folder && !from.startsWith("folder:") && at > 0.25 && at < 0.75) { forget(); hint(over, "into"); drop = { from, to: over.dataset.drag!, place: "into" }; }
          else {
            hint(null);
            // Pinned notes stay ahead of the others, so they only trade places among themselves.
            if (!over.querySelector(".note-pinned") !== !card!.querySelector(".note-pinned")) forget();
            else if (waiting !== over) { forget(); waiting = over; dwell = window.setTimeout(makeRoom, DWELL); }
          }
        }
      }
      ghost?.classList.toggle("out", drop?.place === "out");
    };
    /** Where the card was left among the others, if that is somewhere new. */
    const moved_to = (): Drop | null => {
      const i = order.indexOf(card!);
      if (i === cards.indexOf(card!)) return null;
      const next = order[i + 1], previous = order[i - 1], from = card!.dataset.drag!;
      return next ? { from, to: next.dataset.drag!, place: "before" } : previous ? { from, to: previous.dataset.drag!, place: "after" } : null;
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
      cards = Array.from(card.parentElement!.children).filter((c): c is HTMLElement => c instanceof HTMLElement && c.hasAttribute("data-drag"));
      order = [...cards];
      travelled = false;
      document.documentElement.classList.add("bm-dragging");
      getSelection()?.removeAllRanges();
      navigator.vibrate?.(12);
      follow();
      frame = requestAnimationFrame(scroll);
    };
    const end = (commit: boolean) => {
      clearTimeout(timer); cancelAnimationFrame(frame);
      const dragged = !!ghost, from = card, held = ghost;
      if (commit && waiting) makeRoom(); // let go before the pause was up
      forget();
      const done = dragged && commit ? drop ?? moved_to() : null;
      hint(null);
      document.documentElement.classList.remove("bm-dragging");
      ghost = card = null; drop = null; pointer = -1;
      if (!dragged || !from) return;
      // The release that ends a drag must not open the link underneath.
      const swallow = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, true), 50);
      const list = from.parentElement;
      if (!commit) arrangeCards(cards, null);
      else if (!travelled) latest.current.onHold?.(from.dataset.drag!); // held and let go without moving
      else if (done) {
        // The cards are already where they belong, so the saved order replaces the preview in one step.
        if (list) { list.dataset.still = "1"; window.setTimeout(() => delete list.dataset.still, 100); }
        flushSync(() => latest.current.onDrop(done));
        for (const c of cards) c.style.order = "";
      } else for (const c of cards) c.style.order = "";
      const land = () => { held!.remove(); from.classList.remove("dragging"); };
      // The floating copy settles into the card's place.
      if (calm() || !from.isConnected || (done && (done.place === "into" || done.place === "out"))) return land();
      const box = from.getBoundingClientRect();
      held!.animate([{ transform: held!.style.transform }, { transform: `translate3d(${box.left}px,${box.top}px,0)` }], { duration: 180, easing: EASE }).onfinish = land;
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
