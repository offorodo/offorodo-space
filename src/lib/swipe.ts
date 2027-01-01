/** Rules for the swipe that opens and closes a side panel. Kept apart from the DOM so they can be tested. */
export const EDGE = 64;      // px from the left where an opening swipe may start
const SLOP = 10;             // movement before the direction is decided
const HOLD_MS = 450;         // resting longer is a long press, which selects text
const FLICK = 0.45;          // px per ms

/** `null` while undecided; true for a swipe in the wanted direction; false to leave the touch alone. */
export function decide(dx: number, dy: number, held: number, opening: boolean): boolean | null {
  if (Math.hypot(dx, dy) < SLOP) return held > HOLD_MS ? false : null;
  return held <= HOLD_MS && Math.abs(dx) > Math.abs(dy) * 1.5 && (opening ? dx > 0 : dx < 0);
}

/** Where the panel settles: past a third of its width, or flicked that way. */
export function settle(opening: boolean, dx: number, velocity: number, width: number): boolean {
  const travelled = opening ? dx : -dx, speed = opening ? velocity : -velocity;
  const done = speed > FLICK || (travelled > width / 3 && speed > -FLICK);
  return opening ? done : !done;
}
