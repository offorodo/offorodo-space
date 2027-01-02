/** Animates entries that join a list already on screen, such as fresh data arriving after the saved copy. */
export function animateNew(root: HTMLElement) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const watch = new MutationObserver((changes) => {
    const added = new Map<Element, Element[]>();
    for (const change of changes) {
      for (const node of change.addedNodes) {
        if (!(node instanceof HTMLElement) || !node.matches("li, .ov-item")) continue;
        const list = change.target as Element;
        added.set(list, [...(added.get(list) ?? []), node]);
      }
    }
    for (const [list, entries] of added) {
      // A list filling for the first time, or being redrawn whole, is not news.
      if (entries.length >= list.children.length) continue;
      // Nor is a list that was just rearranged by dragging.
      if ((list as HTMLElement).dataset.still) continue;
      entries.filter((e) => e.isConnected).forEach((entry, i) => entry.animate([
        { opacity: 0, translate: "0 -16px", scale: .94, boxShadow: "0 0 0 0 transparent" },
        { opacity: 1, translate: "0 0", scale: 1, boxShadow: "0 0 0 4px color-mix(in srgb, currentColor 22%, transparent)", offset: .55 },
        { opacity: 1, translate: "0 0", scale: 1, boxShadow: "0 0 0 0 transparent" },
      ], { duration: 420, delay: Math.min(i, 3) * 30, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
    }
  });
  watch.observe(root, { childList: true, subtree: true });
  return () => watch.disconnect();
}
