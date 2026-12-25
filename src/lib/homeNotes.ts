import { DEFAULT_SECTIONS, joinBody, splitBody } from "./sections";
import type { Section } from "./api/types";

/** The API keeps at most this many posts and notes, and this much text in each. */
export const MAX_SECTIONS = 100;
export const MAX_BODY = 2000;

export const noteSectionId = (noteId: string) => `note_${noteId}`.slice(0, 64);

/** The homepage shows plain text, so Markdown marks are removed but line breaks kept. */
export const plainText = (markdown: string) => markdown
  .replace(/^```.*$\n?/gm, "")
  .replace(/^[ \t]{0,3}(#{1,6}|>)[ \t]+/gm, "")
  .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
  .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/(\*\*|__|~~|`)(.+?)\1/g, "$2")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

type Note = { id: string; name: string; content: string };

export function addNote(sections: Section[] = DEFAULT_SECTIONS, note: Note): Section[] {
  const id = noteSectionId(note.id);
  if (sections.some((s) => s.id === id)) return sections.map((s) => (s.id === id ? { ...s, hidden: false } : s));
  const heading = note.name.replace(/\.md$/i, "").trim().slice(0, 120) || "Untitled";
  return [{ id, heading, body: plainText(note.content).slice(0, MAX_BODY) }, ...sections];
}

export const removeNote = (sections: Section[] = DEFAULT_SECTIONS, noteId: string) => sections.filter((s) => s.id !== noteSectionId(noteId));

/** Refreshes the text after an edit. A title or picture set in Admin stays. */
export const syncNote = (sections: Section[] = DEFAULT_SECTIONS, note: Note) => sections.map((s) => {
  if (s.id !== noteSectionId(note.id)) return s;
  const { image } = splitBody(s.body);
  const room = MAX_BODY - joinBody(image, "").length;
  return { ...s, body: joinBody(image, plainText(note.content).slice(0, room)) };
});
