import type { Section } from "./api/types";

/** Shown until the owner saves their own sections. */
export const DEFAULT_SECTIONS: Section[] = [
  { id: "workshop", heading: "The workshop", body: "Some things begin as a small irritation or a passing curiosity. Here they are given room to become something useful, then tended and revised." },
  { id: "commonplace", heading: "The commonplace book", body: "Readers once copied the lines they could not bear to lose into a single volume. This is that habit, carried on with newer tools." },
];

/** Journal ("post"), notes, reading and the closing words are all homepage sections, told apart by id. Older entries count as posts. */
export type EntryKind = "post" | "note" | "reading" | "closing";
export const kindOf = (id: string): EntryKind => (["note", "reading", "closing"] as const).find(k => id.startsWith(`${k}_`)) ?? "post";
/** An optional picture is kept as the first line of the body, so the API needs no new field. */
export function splitBody(body: string) {
  const m = body.match(/^!\[\]\(([^)\s]*)\)\n?/);
  return { image: m?.[1] ?? "", text: m ? body.slice(m[0].length) : body };
}
export const joinBody = (image: string, text: string) => image ? `![](${image.replace(/\s/g, "").replace(/\)/g, "%29")})\n${text}` : text;
