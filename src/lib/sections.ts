import type { Section } from "./api/types";

/** Shown until the owner saves their own sections. */
export const DEFAULT_SECTIONS: Section[] = [
  { id: "workshop", heading: "The workshop", body: "Some things begin as a small irritation or a passing curiosity. Here they are given room to become something useful, then tended and revised." },
  { id: "commonplace", heading: "The commonplace book", body: "Readers once copied the lines they could not bear to lose into a single volume. This is that habit, carried on with newer tools." },
];

/** Posts and Notes are homepage sections, told apart by id. Older entries count as posts. */
export const kindOf = (id: string): "post" | "note" => id.startsWith("note_") ? "note" : "post";
/** An optional picture is kept as the first line of the body, so the API needs no new field. */
export function splitBody(body: string) {
  const m = body.match(/^!\[\]\(([^)\s]*)\)\n?/);
  return { image: m?.[1] ?? "", text: m ? body.slice(m[0].length) : body };
}
export const joinBody = (image: string, text: string) => image ? `![](${image.replace(/\s/g, "").replace(/\)/g, "%29")})\n${text}` : text;
export const BLOCKS = [["now","Now"],["posts","Posts"],["latest","Lately"],["links","Links"],["projects","Projects"],["collections","Collections"],["elsewhere","Elsewhere"],["notes","Notes"],["photos","Photos"],["files","Files"],["quote","Quote"],["timeline","Timeline"],["interests","Interests"],["glance","At a glance"],["contact","Say hello"]] as const;
export type BlockId = (typeof BLOCKS)[number][0];
/** The saved order, with any block it does not mention added at the end. */
export function blockOrder(saved: string[] = []): BlockId[] {
  const all = BLOCKS.map(b => b[0]);
  return [...new Set([...saved.filter((x): x is BlockId => (all as string[]).includes(x)), ...all])];
}
export const blockLabel = (id: BlockId) => BLOCKS.find(b => b[0] === id)![1];
