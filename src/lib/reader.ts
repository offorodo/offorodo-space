/** Finds a saved quote again after the note has changed: the copy nearest to where it was. -1 if it is gone. */
export function locate(text: string, quote: string, start: number) {
  let best = -1;
  for (let at = text.indexOf(quote); at >= 0; at = text.indexOf(quote, at + 1)) {
    if (best < 0 || Math.abs(at - start) < Math.abs(best - start)) best = at;
  }
  return best;
}
