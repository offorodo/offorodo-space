type Box = { left: number; top: number; bottom: number; width: number };
type Size = { width: number; height: number };

const GAP = 10, EDGE = 8;
const clamp = (v: number, max: number) => Math.max(EDGE, Math.min(v, max - EDGE));

/** Where a floating bar goes for a selection, in viewport pixels. `null` once the text is scrolled away. */
export function placeToolbar(box: Box, bar: Size, view: Size, preferBelow = false): { left: number; top: number } | null {
  if (box.bottom < 0 || box.top > view.height) return null;
  const above = box.top - bar.height - GAP, below = box.bottom + GAP;
  const fitsBelow = below + bar.height <= view.height - EDGE;
  const top = preferBelow ? (fitsBelow ? below : above) : (above >= EDGE ? above : below);
  return { left: clamp(box.left + box.width / 2 - bar.width / 2, view.width - bar.width), top: clamp(top, view.height - bar.height) };
}
