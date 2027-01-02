/** When a newer deploy has been saved, switch to it without getting in the way. */
export type Moment = { sinceStart: number; touched: boolean; typed: boolean; hidden: boolean };

/** Long enough after start that a reload would feel like the app jumping. */
export const STILL_OPENING = 8000;

export function shouldReload({ sinceStart, touched, typed, hidden }: Moment) {
  // Anything typed may not be saved yet, so leave the page until the next start.
  if (typed) return false;
  return hidden || (!touched && sinceStart < STILL_OPENING);
}
