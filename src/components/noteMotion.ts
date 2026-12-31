import { flushSync } from "react-dom";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const cards = () => Array.from(document.querySelectorAll<HTMLElement>("[data-note]"));

/** Applies a change to the list, then slides each remaining card from its old place to its new one. */
export function glide(change: () => void) {
  if (still()) return change();
  const before = new Map(cards().map((c) => [c.dataset.note, c.getBoundingClientRect()]));
  flushSync(change);
  for (const card of cards()) {
    const old = before.get(card.dataset.note), now = card.getBoundingClientRect();
    if (!old || (old.left === now.left && old.top === now.top)) continue;
    card.animate([{ transform: `translate(${old.left - now.left}px, ${old.top - now.top}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
  }
}

/** Shrinks a card away. Resolves when it is gone from view. */
export async function leave(id: string, delay: number) {
  const card = cards().find((c) => c.dataset.note === id);
  if (!card || still()) return;
  await card.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .85 }], { duration: 260, delay, easing: "ease-in", fill: "forwards" }).finished.catch(() => {});
}
