import { describe, expect, it } from "vitest";
import { addNote, removeNote, syncNote, plainText, MAX_BODY } from "./homeNotes";

const note = { id: "file_1", name: "Morning.md", content: "# Title\n\nSome **bold** [link](https://a.example)" };

describe("homepage notes", () => {
  it("adds once, newest first, as plain text", () => {
    const one = addNote([{ id: "a", heading: "A", body: "" }], note);
    expect(one.map((s) => s.id)).toEqual(["note_file_1", "a"]);
    expect(one[0]).toMatchObject({ heading: "Morning", body: "Title\n\nSome bold link" });
    expect(addNote(one, note)).toHaveLength(2);
  });
  it("removes only that note", () => {
    expect(removeNote(addNote([], note), note.id)).toEqual([]);
  });
  it("syncs text but keeps the title and picture, within the limit", () => {
    const [s] = syncNote([{ id: "note_file_1", heading: "Mine", body: "![](https://a.example/x.png)\nold" }], { ...note, content: "n".repeat(3000) });
    expect(s.heading).toBe("Mine");
    expect(s.body.startsWith("![](https://a.example/x.png)\n")).toBe(true);
    expect(s.body).toHaveLength(MAX_BODY);
  });
  it("leaves snake_case alone", () => {
    expect(plainText("use my_file_name here")).toBe("use my_file_name here");
  });
});
