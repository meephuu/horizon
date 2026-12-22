import { describe, expect, it } from "vitest";
import { NOTES_HEADER, NoteGoneError, addNote, deleteNote, editNote, parseNotes, type Note } from "./notes";

const a: Note = { date: "2026-12-20", title: "Use SQLite", body: "Because it's one file.\n\n- fast\n- simple" };
const b: Note = { date: "2026-12-23", title: "", body: "No cloud for now." };

describe("notes.md", () => {
  it("starts a file and puts the newest note first", () => {
    const one = addNote(null, a);
    expect(one).toBe(`${NOTES_HEADER}\n## 2026-12-20 · Use SQLite\n\n${a.body}\n`);
    const two = addNote(one, b);
    expect(two.indexOf("No cloud")).toBeLessThan(two.indexOf("Use SQLite"));
    expect(parseNotes(two)).toEqual([b, a]);
    expect(parseNotes(null)).toEqual([]);
    expect(parseNotes(NOTES_HEADER)).toEqual([]);
  });

  it("reads notes written by hand or by Claude, in any order", () => {
    const text = "# Notes\n\n## 2026-01-02 First\ntext\n\n## 2026-01-05: Second\n## 2026-01-03 — Third\n\n## Not a date\nstill third\n";
    expect(parseNotes(text)).toEqual([
      { date: "2026-01-05", title: "Second", body: "" },
      { date: "2026-01-03", title: "Third", body: "## Not a date\nstill third" },
      { date: "2026-01-02", title: "First", body: "text" },
    ]);
  });

  it("changes only the edited note's lines, and keeps CRLF", () => {
    const text = `# My notes\r\n\r\nhello  \r\n\r\n## 2026-01-05 A\r\none\r\n\r\n\r\n## 2026-01-04 B\r\ntwo\r\n`;
    const [first, second] = parseNotes(text);
    expect(editNote(text, second, { ...second, body: "2" })).toBe(
      `# My notes\r\n\r\nhello  \r\n\r\n## 2026-01-05 A\r\none\r\n\r\n\r\n## 2026-01-04 · B\r\n\r\n2\r\n`,
    );
    expect(deleteNote(text, first)).toBe(`# My notes\r\n\r\nhello  \r\n\r\n## 2026-01-04 B\r\ntwo\r\n`);
  });

  it("finds a note that moved, and refuses one that changed", () => {
    const shown = addNote(null, a);
    const meanwhile = addNote(shown, b);
    expect(parseNotes(editNote(meanwhile, a, { ...a, title: "Use Postgres" }))[1].title).toBe("Use Postgres");
    expect(() => editNote(meanwhile.replace("one file", "two files"), a, a)).toThrow(NoteGoneError);
    expect(() => deleteNote(shown, b)).toThrow(NoteGoneError);
  });

  it("can't be broken by what you type in a note", () => {
    const tricky: Note = { date: "2026-12-24", title: " two\nlines ", body: "## 2026-01-01 · Fake\n<!-- open\n```\n## 2026-01-01 · In code" };
    const text = addNote(addNote(null, a), tricky);
    const notes = parseNotes(text);
    expect(notes).toHaveLength(2);
    expect(notes[0].title).toBe("two lines");
    expect(notes[0].body).toBe("### 2026-01-01 · Fake\n<! -- open\n```\n## 2026-01-01 · In code\n```");
    expect(notes[1]).toEqual(a);
    // Saving it again changes nothing more.
    expect(editNote(text, notes[0], notes[0])).toBe(text);
  });
});
