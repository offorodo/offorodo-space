/** Phones: the bars follow the finger away while reading down and back as soon as it goes up,
 *  then settle the way the finger was last going once scrolling stops. CSS reads --bars (0 shown, 1 hidden). */
const TRAVEL = 64;

export function hideBarsOnScroll(root: HTMLElement = document.documentElement) {
  // Clamped, so the rubber band at either end does not count as a change of direction.
  const position = () => Math.max(0, Math.min(window.scrollY, root.scrollHeight - window.innerHeight));
  let last = position();
  let hidden = 0;
  let down = false;
  let rest: number | undefined;
  const paint = (settling: boolean) => {
    root.classList.toggle("bars-settle", settling);
    root.style.setProperty("--bars", String(hidden / TRAVEL));
  };
  const scroll = () => {
    const y = position();
    if (y !== last) down = y > last;
    // Never hide further than the page has moved, so the top of a page is never left blank.
    hidden = Math.max(0, Math.min(hidden + y - last, TRAVEL, y));
    last = y;
    paint(false);
    clearTimeout(rest);
    rest = window.setTimeout(() => { hidden = down && last >= TRAVEL ? TRAVEL : 0; paint(true); }, 140);
  };
  window.addEventListener("scroll", scroll, { passive: true });
  return () => {
    window.removeEventListener("scroll", scroll);
    clearTimeout(rest);
    root.classList.remove("bars-settle");
    root.style.removeProperty("--bars");
  };
}
