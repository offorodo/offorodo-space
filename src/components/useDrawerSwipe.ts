"use client";
import { useEffect, useRef } from "react";
import { decide, EDGE, settle } from "@/lib/swipe";

/** Something under the finger that can itself scroll that way, such as a wide table or a slider. */
function scrollsSideways(from: Element | null, opening: boolean) {
  for (let el = from; el && el !== document.body; el = el.parentElement) {
    if (el.matches("input, textarea, select")) return true;
    const room = el.scrollWidth - el.clientWidth;
    if (room > 1 && /auto|scroll/.test(getComputedStyle(el).overflowX) && (opening ? el.scrollLeft > 0 : el.scrollLeft < room - 1)) return true;
  }
  return false;
}

/** Touch only, so selecting text with a mouse is never affected. The panel follows the finger. */
export function useDrawerSwipe(open: boolean, set: (open: boolean) => void) {
  const latest = useRef({ open, set });
  latest.current = { open, set };

  useEffect(() => {
    let id = -1, x = 0, y = 0, at = 0, lastX = 0, lastAt = 0, velocity = 0, width = 320;
    let state: "idle" | "watching" | "swiping" = "idle", opening = false;
    let panel: HTMLElement | null = null, shade: HTMLElement | null = null;

    const clear = () => {
      for (const el of [panel, shade]) el?.removeAttribute("style");
      state = "idle"; id = -1;
    };
    const start = (e: TouchEvent) => {
      if (state === "swiping") return;
      state = "idle";
      const touch = e.touches[0], target = e.target as Element;
      if (e.touches.length !== 1 || !touch) return;
      panel = document.getElementById("highlights-drawer");
      shade = document.querySelector<HTMLElement>(".drawer-shade");
      // With a mouse the panel sits on the right and opens from its button.
      if (!panel || !matchMedia("(pointer:coarse)").matches) return;
      opening = !latest.current.open;
      // Selected text and its handles, dialogs and the highlight toolbar keep their own touches.
      if (!getSelection()?.isCollapsed || target.closest(".hl-bar, [role=dialog]")) return;
      if (opening ? touch.clientX > EDGE : !target.closest(".drawer, .drawer-shade")) return;
      if (scrollsSideways(target, opening)) return;
      id = touch.identifier; state = "watching";
      x = lastX = touch.clientX; y = touch.clientY; at = lastAt = e.timeStamp; velocity = 0;
      width = panel.offsetWidth || 320;
    };
    const move = (e: TouchEvent) => {
      if (state === "idle") return;
      const touch = Array.from(e.touches).find((t) => t.identifier === id);
      if (!touch || e.touches.length !== 1) return cancel();
      const dx = touch.clientX - x;
      if (state === "watching") {
        const swipe = decide(dx, touch.clientY - y, e.timeStamp - at, opening);
        if (swipe === null) return;
        if (!swipe || !e.cancelable || !getSelection()?.isCollapsed) { state = "idle"; return; }
        state = "swiping";
      }
      e.preventDefault();
      if (e.timeStamp > lastAt) velocity = (touch.clientX - lastX) / (e.timeStamp - lastAt);
      lastX = touch.clientX; lastAt = e.timeStamp;
      const shown = Math.min(1, Math.max(0, opening ? dx / width : 1 + dx / width));
      panel!.style.cssText = `transition:none;visibility:visible;transform:translateX(${(shown - 1) * 100}%)`;
      if (shade) shade.style.cssText = `transition:none;visibility:visible;opacity:${shown}`;
    };
    const end = (e: TouchEvent) => {
      if (state !== "swiping") { state = "idle"; return; }
      e.preventDefault(); // the lift must not click what is under it
      // A finger that rested before lifting is not a flick.
      const next = settle(opening, lastX - x, e.timeStamp - lastAt > 100 ? 0 : velocity, width);
      latest.current.set(next);
      clear();
    };
    const cancel = () => { if (state === "swiping") clear(); state = "idle"; };

    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", cancel);
    return () => {
      clear();
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, []);
}
