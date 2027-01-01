/** What Android Back should do inside the app: close a layer, or go to the previous page. */

/** Adds a page to the trail; going to the page before this one counts as going back. */
export function visit(trail: string[], path: string): string[] {
  if (trail[trail.length - 1] === path) return trail;
  if (trail[trail.length - 2] === path) return trail.slice(0, -1);
  return [...trail, path].slice(-50);
}

/** Closes the topmost dialog or popup. False when nothing was open. */
export function closeTopLayer(doc: Document = document): boolean {
  const escape = (target: Element) => target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  const dialogs = doc.querySelectorAll('[role="dialog"][aria-modal="true"]');
  const dialog = dialogs[dialogs.length - 1];
  if (dialog) {
    const active = doc.activeElement;
    // Some dialogs listen on their own field, others on the window.
    escape(active && dialog.contains(active) ? active : dialog.querySelector("input") ?? dialog);
    return true;
  }
  const picking = doc.querySelector(".pick-bar");
  if (picking) { escape(picking); return true; }
  const menu = doc.querySelector<HTMLDetailsElement>("details.more[open]");
  if (menu) { menu.open = false; return true; }
  const dock = doc.querySelector(".dock-panel") && doc.querySelector<HTMLButtonElement>('.dock [aria-expanded="true"]');
  if (dock) { dock.click(); return true; }
  // The shade is fixed, so it has no offsetParent; it is hidden by CSS on wide screens.
  const shade = doc.querySelector<HTMLElement>('.drawer-shade[data-open="true"]');
  if (shade && getComputedStyle(shade).display !== "none") { shade.click(); return true; }
  return false;
}
