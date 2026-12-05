import { describe, expect, it } from "vitest";
import { RULES_END, RULES_LINES, RULES_START, withRules } from "./claudeRules";

const block = (eol = "\n") => RULES_LINES.join(eol);
const text = (r: ReturnType<typeof withRules>) => {
  if (!r.ok) throw new Error(r.error);
  return r.text;
};

describe("withRules", () => {
  it("creates CLAUDE.md with just the block", () => {
    expect(text(withRules(null, true))).toBe(block() + "\n");
    expect(text(withRules("", true))).toBe(block() + "\n");
  });

  it("leaves a missing file missing when turned off", () => {
    expect(text(withRules(null, false))).toBeNull();
  });

  it("adds the block after the user's text, with a blank line between", () => {
    expect(text(withRules("# My rules\nBe nice.\n", true))).toBe(`# My rules\nBe nice.\n\n${block()}\n`);
    expect(text(withRules("# No newline at the end", true))).toBe(`# No newline at the end\n\n${block()}\n`);
  });

  it("keeps Windows line endings", () => {
    expect(text(withRules("# Mine\r\nText\r\n", true))).toBe(`# Mine\r\nText\r\n\r\n${block("\r\n")}\r\n`);
  });

  it("adding then removing gives back the original file", () => {
    for (const original of ["# Mine\nText\n", "# Mine\r\nText\r\n", "No newline", "# Mine\n\n\nText\n"]) {
      const added = text(withRules(original, true))!;
      expect(text(withRules(added, false))).toBe(original.endsWith("\n") ? original : original + "\n");
    }
  });

  it("only rewrites the lines between the markers", () => {
    const old = `# Top\n\n${RULES_START}\nold rules\n${RULES_END}\n\n## Below\nkeep me\n`;
    expect(text(withRules(old, true))).toBe(`# Top\n\n${block()}\n\n## Below\nkeep me\n`);
  });

  it("changes nothing when the block is already current", () => {
    const current = `# Top\n\n${block()}\n`;
    expect(text(withRules(current, true))).toBe(current);
  });

  it("removes the block from the middle of the file", () => {
    const withBlock = `# Top\n\n${block()}\n\n## Below\n`;
    expect(text(withRules(withBlock, false))).toBe("# Top\n\n## Below\n");
  });

  it("deletes the file when only the block was in it", () => {
    expect(text(withRules(block() + "\n", false))).toBeNull();
  });

  it("leaves a file without the block alone when turned off", () => {
    expect(text(withRules("# Mine\n", false))).toBe("# Mine\n");
  });

  it("refuses broken markers", () => {
    for (const broken of [`${RULES_START}\nno end\n`, `no start\n${RULES_END}\n`, `${RULES_END}\n${RULES_START}\n`, `${block()}\n${block()}\n`]) {
      expect(withRules(broken, true).ok).toBe(false);
      expect(withRules(broken, false).ok).toBe(false);
    }
  });
});
