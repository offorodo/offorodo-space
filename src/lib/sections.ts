import type { Section } from "./api/types";

/** Shown until the owner saves their own sections. */
export const DEFAULT_SECTIONS: Section[] = [
  { id: "workshop", heading: "The workshop", body: "Some things begin as a small irritation or a passing curiosity. Here they are given room to become something useful, then tended and revised." },
  { id: "commonplace", heading: "The commonplace book", body: "Readers once copied the lines they could not bear to lose into a single volume. This is that habit, carried on with newer tools." },
];
