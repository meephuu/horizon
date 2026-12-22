import { describe, expect, it } from "vitest";
import { SKILL_VERSION, skillFile, skillState } from "./skill";

describe("Horizon's Claude skill", () => {
  it("starts with the front matter Claude Code needs", () => {
    expect(skillFile()).toMatch(/^---\nname: horizon\ndescription: .+\n---\n/);
  });

  it("knows its own copy, with either line ending", () => {
    expect(skillState(skillFile())).toBe("current");
    expect(skillState(skillFile().replace(/\n/g, "\r\n"))).toBe("current");
  });

  it("tells nothing, someone else's, an edited and an old copy apart", () => {
    expect(skillState(null)).toBe("missing");
    expect(skillState("---\nname: horizon\n---\nBy hand\n")).toBe("other");
    expect(skillState(skillFile().replace("Horizon", "My Horizon"))).toBe("changed");
    expect(skillState(skillFile("---\nname: horizon\n---\nOld text\n", SKILL_VERSION - 1))).toBe("outdated");
  });

  it("updates other text with the same version number", () => {
    expect(skillState(skillFile("Before the last edit\n", SKILL_VERSION))).toBe("outdated");
  });

  it("leaves a newer Horizon's copy alone", () => {
    expect(skillState(skillFile("Later text\n", SKILL_VERSION + 1))).toBe("current");
  });
});
