/** Phones: reading down puts the bars away, any move back up returns them. Away from the top
 *  ("scrolled"), the header returns only as its small capsule of buttons.
 *  Only a class flips; CSS slides the bars with transforms, so scrolling never waits on script or layout. */
const TOP = 64;
const STEP = 10;

export function hideBarsOnScroll(root: HTMLElement = document.documentElement) {
  // Clamped, so the rubber band at either end does not count as a change of direction.
  const position = () => Math.max(0, Math.min(window.scrollY, root.scrollHeight - window.innerHeight));
  let last = position();
  const scroll = () => {
    const y = position();
    root.classList.toggle("scrolled", y >= TOP);
    if (y < TOP) root.classList.remove("bars-hidden");
    else if (Math.abs(y - last) < STEP) return;
    else root.classList.toggle("bars-hidden", y > last);
    last = y;
  };
  window.addEventListener("scroll", scroll, { passive: true });
  return () => {
    window.removeEventListener("scroll", scroll);
    root.classList.remove("bars-hidden", "scrolled");
  };
}
