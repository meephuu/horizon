import { describe, expect, it } from "vitest";
import { findCommands } from "./commands";
import { loadProject, type Project } from "./model";

const make = (name: string, over: Partial<Project> = {}): Project => ({
  ...loadProject(`D:/p/${name}`, {
    folderExists: true,
    projectJson: JSON.stringify({ name }),
    roadmap: "## v1 {#m1 status:active}\n- [ ] A {#t1}\n",
    roadmapModified: 1,
  }),
  ...over,
});
const alpha = make("Alpha");
const beta = make("Beta");
const ctx = { projects: [alpha, beta], canEdit: () => true };
const ids = (q: string, over = {}) => findCommands(q, { ...ctx, ...over }).map((c) => (c.project ? `${c.id}:${c.project.meta.name}` : c.id));

describe("findCommands", () => {
  it("lists the open project's commands, then the app's, with nothing typed", () => {
    const all = ids("", { current: alpha });
    expect(all[0]).toBe("claude:Alpha");
    expect(all).toContain("go-dashboard");
    expect(all.some((x) => x.endsWith(":Beta"))).toBe(false);
    expect(ids("")).toEqual(["go-dashboard", "go-my-tasks", "go-activity", "go-settings", "add-project"]);
  });

  it("needs every word, in the label, the project's name or a related word", () => {
    expect(ids("board", { current: alpha })).toEqual(["board:Alpha", "go-dashboard"]);
    expect(ids("kanban", { current: alpha })).toEqual(["board:Alpha"]);
    expect(ids("board nope", { current: alpha })).toEqual([]);
  });

  it("starts Claude in any project, the open one first", () => {
    expect(ids("start claude", { current: beta }).slice(0, 2)).toEqual(["claude:Beta", "claude:Alpha"]);
    expect(ids("claude alpha", { current: beta })).toEqual(["claude:Alpha"]);
  });

  it("leaves a project's name alone to the project results", () => {
    expect(ids("alpha", { current: alpha })).toEqual([]);
  });

  it("puts labels before related words", () => {
    expect(ids("settings", { current: alpha }).slice(0, 2)).toEqual(["project-settings:Alpha", "go-settings"]);
    expect(ids("add")[0]).toBe("add-project");
  });

  it("leaves out what can't work", () => {
    const readOnly = findCommands("", { ...ctx, current: alpha, canEdit: () => false }).map((c) => c.id);
    expect(readOnly).not.toContain("new-task");
    const gone = make("Gone", { problem: { kind: "missing-folder" } as Project["problem"], roadmap: null });
    const left = findCommands("", { ...ctx, current: gone }).filter((c) => c.project).map((c) => c.id);
    expect(left).toEqual(["overview", "project-settings"]);
  });
});
