import { describe, expect, it } from "vitest";
import { allTasks, parseRoadmap, subtasks, taskDescription } from "@/lib/roadmap";
import { guessType, importedRoadmapText, importSummary, readTodo } from "./importTodo";
import { newRoadmapText } from "./model";

const TODO = `# TODO

Some notes about the project.

- [ ] Loose task

## Backend

- [x] Set up the database
- [ ] Login API
  Needs rate limiting.
  - [x] Password hash
  - [ ] Tokens
    - [ ] Refresh tokens
- [/] Write docs

### Ideas (later)

* [ ] Dark mode {#t3}
1. [-] Old idea

\`\`\`
- [ ] not a task, inside code
\`\`\`

<!--
- [ ] not a task, inside a comment
-->

## Empty heading
`;

describe("readTodo", () => {
  it("turns checkboxes into tasks, headings into milestones", () => {
    const plan = readTodo(TODO);
    expect(plan.milestones.map((m) => m.title)).toEqual(["v0.1", "Backend", "Ideas (later)"]);
    expect(plan.milestones[0].tasks.map((t) => t.title)).toEqual(["Loose task"]);

    const backend = plan.milestones[1].tasks;
    expect(backend.map((t) => [t.title, t.status])).toEqual([
      ["Set up the database", "done"],
      ["Login API", "todo"],
      ["Write docs", "in_progress"],
    ]);
    expect(backend[1].description).toEqual(["Needs rate limiting."]);
    expect(backend[1].subtasks).toEqual([
      { title: "Password hash", done: true },
      { title: "Tokens", done: false },
      { title: "Refresh tokens", done: false },
    ]);

    const ideas = plan.milestones[2].tasks;
    expect(ideas.map((t) => [t.title, t.status])).toEqual([
      ["Dark mode (#t3)", "todo"],
      ["Old idea", "cancelled"],
    ]);
    expect(plan).toMatchObject({ tasks: 6, done: 1, subtasks: 3 });
    expect(importSummary(plan)).toBe("6 tasks (1 done) and 3 subtasks in 3 milestones");
  });

  it("gives an empty plan for a file without checkboxes", () => {
    const plan = readTodo("# Roadmap\n\n- plain bullet\n");
    expect(plan.tasks).toBe(0);
    expect(importedRoadmapText(plan, "2026-12-15")).toBe(newRoadmapText("2026-12-15"));
  });

  it("merges groups with the same name and handles CRLF", () => {
    const plan = readTodo("- [ ] a\r\n# Todo\r\n- [x] b\r\n");
    expect(plan.milestones).toHaveLength(1);
    expect(plan.milestones[0].tasks.map((t) => t.title)).toEqual(["a", "b"]);
    expect(importSummary(plan)).toBe("2 tasks (1 done) in 1 milestone");
  });
});

describe("importedRoadmapText", () => {
  it("writes a roadmap Horizon reads back the same way, with IDs and milestone states", () => {
    const text = importedRoadmapText(readTodo(TODO), "2026-12-15");
    const r = parseRoadmap(text);
    expect(r.issues).toEqual([]);
    expect(text).toContain("Managed by Horizon");
    expect(r.milestones.map((m) => [m.id, m.title, m.status, m.start])).toEqual([
      ["m1", "v0.1", "active", "2026-12-15"],
      ["m2", "Backend", "planned", undefined],
      ["m3", "Ideas (later)", "planned", undefined],
    ]);
    const tasks = allTasks(r);
    expect(tasks.map((t) => t.id)).toEqual(["t1", "t2", "t3", "t4", "t5", "t6"]);
    expect(tasks.map((t) => t.title)).toContain("Dark mode (#t3)");
    const login = tasks.find((t) => t.title === "Login API")!;
    expect(taskDescription(login)).toBe("Needs rate limiting.");
    expect(subtasks(login).map((s) => [s.title, s.done])).toEqual([
      ["Password hash", true],
      ["Tokens", false],
      ["Refresh tokens", false],
    ]);
  });

  it("marks finished milestones done and makes the first unfinished one active", () => {
    const text = importedRoadmapText(readTodo("## v1\n- [x] a\n- [-] b\n## v2\n- [ ] c\n## v3\n- [ ] d\n"), "2026-12-15");
    expect(parseRoadmap(text).milestones.map((m) => m.status)).toEqual(["done", "active", "planned"]);
  });
});

describe("guessType", () => {
  it("prefers code, then uni, then creative", () => {
    expect(guessType(["LaTeX", "Python"])).toBe("code");
    expect(guessType(["LaTeX", "Krita"])).toBe("uni");
    expect(guessType(["Blender"])).toBe("creative");
    expect(guessType([])).toBe("code");
  });
});
