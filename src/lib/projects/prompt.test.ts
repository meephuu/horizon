import { describe, expect, it } from "vitest";
import { claudePrompt, DEFAULT_PROMPT_TEMPLATE, promptTemplateIssue, usableTemplate, draftRoadmapPrompt } from "./prompt";

describe("claudePrompt", () => {
  it("is one line with the task's ID and title", () => {
    expect(claudePrompt({ id: "t1", title: "Set up\n Tauri's project" })).toBe(
      "Work on task #t1 'Set up Tauri’s project' from .horizon/roadmap.md. Read the task and its subtasks first, mark it in progress, and update subtasks as you finish them.",
    );
  });

  it("fills in your template, on one line", () => {
    const template = "Do #{id} ({title})\nfor {milestone}.\n\nThen {id} is done.";
    expect(claudePrompt({ id: "t4", title: "Fix 'login'", milestone: "v0.1 Beta" }, template)).toBe(
      "Do #t4 (Fix ’login’) for v0.1 Beta. Then t4 is done.",
    );
  });

  it("leaves {milestone} empty when there's none", () => {
    expect(claudePrompt({ id: "t4", title: "A" }, "#{id} in {milestone} now")).toBe("#t4 in now");
  });

  it("uses the default when the template is empty or broken", () => {
    const expected = claudePrompt({ id: "t1", title: "A" });
    expect(claudePrompt({ id: "t1", title: "A" }, "   ")).toBe(expected);
    expect(claudePrompt({ id: "t1", title: "A" }, "Work on {title}")).toBe(expected);
    expect(claudePrompt({ id: "t1", title: "A" }, "Work on {id} {name}")).toBe(expected);
  });
});

describe("promptTemplateIssue", () => {
  it("accepts the default and templates with {id}", () => {
    expect(promptTemplateIssue(DEFAULT_PROMPT_TEMPLATE)).toBeNull();
    expect(promptTemplateIssue("Task {id}")).toBeNull();
  });

  it("says what's wrong", () => {
    expect(promptTemplateIssue("")).toBe("It's empty.");
    expect(promptTemplateIssue("Work on {title}")).toBe("It needs {id}, so Claude can find the task.");
    expect(promptTemplateIssue("{id} {Title}")).toBe("{Title} isn't a placeholder. Use {id}, {title} or {milestone}.");
    expect(promptTemplateIssue("{id} {}")).toBe("{} isn't a placeholder. Use {id}, {title} or {milestone}.");
  });

  it("usableTemplate falls back to the default", () => {
    expect(usableTemplate(undefined)).toBe(DEFAULT_PROMPT_TEMPLATE);
    expect(usableTemplate("no id")).toBe(DEFAULT_PROMPT_TEMPLATE);
    expect(usableTemplate("#{id}")).toBe("#{id}");
  });
});

describe("draftRoadmapPrompt", () => {
  it("is one line and asks Claude to wait before writing", () => {
    const text = draftRoadmapPrompt();
    expect(text).not.toContain("\n");
    expect(text).toContain(".horizon/roadmap.md");
    expect(text).toContain("wait for my answer");
    expect(text).not.toContain("My idea");
  });

  it("adds your idea, flattened and with quotes that can't end it early", () => {
    expect(draftRoadmapPrompt('  A "cosy" game\n\nabout tea  ')).toContain('My idea for it: "A ”cosy” game about tea".');
  });
});
