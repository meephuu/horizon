import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  RoadmapReadOnlyError,
  activateMilestone,
  addMilestone,
  addSubtask,
  addTask,
  allTasks,
  assignIds,
  findTask,
  isReadOnly,
  moveSubtask,
  moveTask,
  parseRoadmap,
  placeTask,
  removeSubtask,
  removeTask,
  serializeRoadmap,
  setTaskDescription,
  subtasks,
  taskDescription,
  taskPriority,
  updateMilestone,
  updateSubtask,
  updateTask,
  type Roadmap,
} from "./index";

const fixture = (name: string) => readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");
const SPEC = fixture("spec-example.md");
const MESSY = fixture("messy.md");

const toCrlf = (s: string) => s.replace(/\n/g, "\r\n");

/** Line numbers (1-based, in the old text) that differ between two texts of the same length. */
function changedLines(before: string, after: string): number[] {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  expect(b.length).toBe(a.length);
  return a.flatMap((line, i) => (line === b[i] ? [] : [i + 1]));
}

function task(r: Roadmap, id: string) {
  const found = findTask(r, id);
  if (!found) throw new Error(`no #${id}`);
  return found.task;
}

describe("round trip: parse → serialize gives back the same bytes", () => {
  const cases: Record<string, string> = {
    "spec example": SPEC,
    "messy file": MESSY,
    "CRLF": toCrlf(MESSY),
    "BOM + CRLF": "﻿" + toCrlf(SPEC),
    "no final newline": SPEC.trimEnd(),
    "several final newlines": SPEC + "\n\n",
    "mixed line endings": "# Roadmap\r\n\n## A {#m1}\r\n- [ ] x {#t1}\n- [ ] y {#t2}\r\n",
    "empty file": "",
    "only a newline": "\n",
    "no milestones": "# Just notes\n\nNothing here yet.\n",
    "unclosed code block": "## A {#m1}\n```\n- [ ] not a task\n",
  };
  for (const [name, text] of Object.entries(cases)) {
    it(name, () => {
      const r = parseRoadmap(text);
      expect(isReadOnly(r)).toBe(false);
      expect(serializeRoadmap(r)).toBe(text);
    });
  }

  it("keeps unchanged lines exactly after an ID-less task gets an ID", () => {
    const after = serializeRoadmap(assignIds(parseRoadmap(MESSY)));
    // Only "## Later" and the two ID-less tasks change.
    expect(changedLines(MESSY, after).length).toBe(4);
  });
});

describe("parsing the spec example", () => {
  const r = parseRoadmap(SPEC);

  it("reads milestones and their attributes", () => {
    expect(r.issues).toEqual([]);
    expect(r.milestones.map((m) => [m.id, m.title, m.status, m.due])).toEqual([
      ["m1", "v0.1 — MVP", "active", "2026-12-20"],
      ["m2", "v0.2 — Polish", undefined, "2027-01-15"],
    ]);
  });

  it("reads tasks with status, priority and due date", () => {
    expect(allTasks(r).map((t) => [t.id, t.title, t.status, taskPriority(t), t.due])).toEqual([
      ["t1", "Set up Tauri project", "in_progress", "high", "2026-12-05"],
      ["t2", "Add Project modal", "todo", "medium", undefined],
      ["t3", "Pick palette", "done", "medium", undefined],
      ["t4", "Timeline view", "todo", "medium", undefined],
    ]);
  });

  it("reads the description and subtasks", () => {
    const t1 = task(r, "t1");
    expect(taskDescription(t1)).toBe("Scaffold the app with React + Tailwind and wire the palette tokens.");
    expect(subtasks(t1).map((s) => [s.title, s.done])).toEqual([
      ["Init Tauri 2 app", true],
      ["Add Tailwind and design tokens", false],
    ]);
  });

  it("keeps the preamble", () => {
    expect(r.preamble.map((l) => l.text)).toEqual(["# Roadmap", ""]);
  });
});

describe("parsing a messy hand-edited file", () => {
  const r = parseRoadmap(MESSY);

  it("ignores tasks and headings in code blocks and HTML comments", () => {
    expect(r.milestones.map((m) => m.title)).toEqual(["Thesis draft", "Later"]);
    expect(allTasks(r).some((t) => t.title.includes("Example") || t.title.includes("commented"))).toBe(false);
  });

  it("keeps unknown attributes and reads tags", () => {
    expect(r.milestones[0].extra).toEqual(["owner:me"]);
    const t1 = task(r, "t1");
    expect(t1.status).toBe("done"); // [X]
    expect(t1.bullet).toBe("*");
    expect(t1.tags).toEqual(["reading", "rag"]);
    expect(t1.extra).toEqual(["estimate:3h"]);
  });

  it("reads a multi-paragraph description and nested subtasks", () => {
    const t2 = task(r, "t2");
    expect(taskDescription(t2)).toBe("Focus on retrieval quality.\n\nSecond paragraph of the description.");
    // Deeper checkboxes stay as raw lines, not subtasks.
    expect(subtasks(t2).map((s) => s.title)).toEqual(["Outline", "Related work", "Experiments"]);
    expect(t2.body.filter((b) => b.kind === "raw").length).toBe(2);
  });

  it("keeps braces in titles that aren't attributes", () => {
    expect(allTasks(r).find((t) => t.title.startsWith("Prompt"))?.title).toBe("Prompt with {name} placeholder");
  });

  it("reads cancelled tasks, ID-less tasks and tab-indented subtasks", () => {
    const tasks = allTasks(r);
    expect(tasks.find((t) => t.title === "Old idea we dropped")?.status).toBe("cancelled");
    const noId = tasks.find((t) => t.title.startsWith("New task Claude"))!;
    expect(noId.id).toBeUndefined();
    expect(subtasks(noId).map((s) => s.title)).toEqual(["tab-indented subtask"]);
  });

  it("ends a task at a paragraph, and finds the task after it", () => {
    expect(task(r, "t3").due).toBe("2027-02-10");
    expect(r.milestones[0].items.some((i) => i.kind === "raw" && i.text === "Paragraph between tasks.")).toBe(true);
  });
});

describe("problems in the file", () => {
  it("reports errors with line numbers and becomes read-only", () => {
    const text = [
      "## A {#m1 status:soon}", // 1: bad milestone status
      "- [ ] One {#t1 priority:urgent}", // 2: bad priority
      "- [ ] Two {#t1}", // 3: duplicate id
      "- [ ] Three {#t3 due:2026-02-30}", // 4: not a real date
      "- [?] Four", // 5: unknown status
    ].join("\n");
    const r = parseRoadmap(text);
    expect(r.issues.map((i) => [i.line, i.severity])).toEqual([
      [1, "error"],
      [2, "error"],
      [3, "error"],
      [4, "error"],
      [5, "error"],
    ]);
    expect(isReadOnly(r)).toBe(true);
    expect(() => serializeRoadmap(r)).toThrow(RoadmapReadOnlyError);
  });

  it("warns (but stays editable) when a task sits above the first milestone", () => {
    const r = parseRoadmap("# Roadmap\n- [ ] Stray task\n\n## A {#m1}\n");
    expect(r.issues).toEqual([expect.objectContaining({ line: 2, severity: "warning" })]);
    expect(isReadOnly(r)).toBe(false);
    expect(allTasks(r)).toEqual([]);
  });
});

describe("editing rewrites only the lines that changed", () => {
  it("status change touches one line", () => {
    const after = serializeRoadmap(updateTask(parseRoadmap(SPEC), "t2", { status: "in_progress" }));
    expect(changedLines(SPEC, after)).toEqual([9]);
    expect(after.split("\n")[8]).toBe("- [/] Add Project modal {#t2 priority:medium}");
  });

  it("keeps the line ending of a CRLF file on changed lines", () => {
    const crlf = toCrlf(SPEC);
    const after = serializeRoadmap(updateTask(parseRoadmap(crlf), "t3", { status: "todo" }));
    expect(after).toBe(crlf.replace("- [x] Pick palette {#t3}", "- [ ] Pick palette {#t3}"));
  });

  it("changing a task keeps its unknown attributes, bullet and indent", () => {
    const after = serializeRoadmap(updateTask(parseRoadmap(MESSY), "t1", { priority: "low" }));
    expect(after).toContain("* [X] Read the RAG survey {#t1 tags:reading,rag estimate:3h}".replace("[X]", "[x]").replace("{#t1 ", "{#t1 priority:low "));
    expect(changedLines(MESSY, after).length).toBe(1);
  });

  it("ticks a subtask", () => {
    const after = serializeRoadmap(updateSubtask(parseRoadmap(SPEC), "t1", 1, { done: true }));
    expect(changedLines(SPEC, after)).toEqual([8]);
    expect(after).toContain("  - [x] Add Tailwind and design tokens\n");
  });

  it("reads and writes a milestone start date", () => {
    const text = "## A {#m1 status:active start:2026-11-14 due:2026-12-20}\n";
    const r = parseRoadmap(text);
    expect([r.milestones[0].start, r.milestones[0].due]).toEqual(["2026-11-14", "2026-12-20"]);
    expect(serializeRoadmap(r)).toBe(text);
    expect(serializeRoadmap(updateMilestone(r, "m1", { start: "2026-11-15" }))).toBe(text.replace("11-14", "11-15"));
    expect(isReadOnly(parseRoadmap("## A {#m1 start:soon}\n"))).toBe(true);
  });

  it("sets the start date when a milestone becomes active, but keeps one already set", () => {
    const after = serializeRoadmap(activateMilestone(parseRoadmap(SPEC), "m2", "2026-12-04"));
    expect(after).toContain("## v0.2 — Polish {#m2 status:active start:2026-12-04 due:2027-01-15}\n");
    const set = parseRoadmap("## A {#m1 start:2026-11-01}\n");
    expect(serializeRoadmap(activateMilestone(set, "m1", "2026-12-04"))).toBe("## A {#m1 status:active start:2026-11-01}\n");
  });

  it("changes a milestone heading", () => {
    const after = serializeRoadmap(updateMilestone(parseRoadmap(SPEC), "m2", { status: "active" }));
    expect(changedLines(SPEC, after)).toEqual([12]);
    expect(after).toContain("## v0.2 — Polish {#m2 status:active due:2027-01-15}\n");
  });
});

describe("adding, moving and removing", () => {
  it("adds a task after the last one with the next free ID", () => {
    const { roadmap, id } = addTask(parseRoadmap(SPEC), "m1", { title: "Welcome page", priority: "low" });
    expect(id).toBe("t5");
    expect(serializeRoadmap(roadmap)).toBe(
      SPEC.replace("- [x] Pick palette {#t3}\n", "- [x] Pick palette {#t3}\n- [ ] Welcome page {#t5 priority:low}\n"),
    );
  });

  it("adds a task at a position", () => {
    const { roadmap } = addTask(parseRoadmap(SPEC), "m1", { title: "First" }, 0);
    expect(allTasks(roadmap).map((t) => t.title)[0]).toBe("First");
    expect(serializeRoadmap(roadmap)).toContain("## v0.1 — MVP {#m1 status:active due:2026-12-20}\n\n- [ ] First {#t5}\n- [/] Set up");
  });

  it("adds a milestone and a first task with tidy blank lines", () => {
    let r = parseRoadmap(SPEC);
    const m = addMilestone(r, { title: "v0.3", due: "2027-03-01" });
    expect(m.id).toBe("m3");
    r = addTask(m.roadmap, "m3", { title: "Inbox" }).roadmap;
    expect(serializeRoadmap(r)).toBe(SPEC + "\n## v0.3 {#m3 due:2027-03-01}\n\n- [ ] Inbox {#t5}\n");
  });

  it("adds the first task to a milestone that has a heading after it", () => {
    const text = "## A {#m1}\n\n## B {#m2}\n\n- [ ] b {#t1}\n";
    const r = addTask(parseRoadmap(text), "m1", { title: "a" }).roadmap;
    expect(serializeRoadmap(r)).toBe("## A {#m1}\n\n- [ ] a {#t2}\n\n## B {#m2}\n\n- [ ] b {#t1}\n");
  });

  it("removes a task with its description and subtasks", () => {
    const after = serializeRoadmap(removeTask(parseRoadmap(SPEC), "t1"));
    expect(after).not.toContain("Scaffold the app");
    expect(after).not.toContain("Init Tauri 2 app");
    expect(after).toContain("## v0.1 — MVP {#m1 status:active due:2026-12-20}\n\n- [ ] Add Project modal");
  });

  it("moves a task to another milestone, keeping its body", () => {
    const r = moveTask(parseRoadmap(SPEC), "t1", "m2", 0);
    expect(r.milestones[1].items.filter((i) => i.kind === "task").map((t) => (t as { id: string }).id)).toEqual(["t1", "t4"]);
    const after = serializeRoadmap(r);
    expect(after).toContain(
      "## v0.2 — Polish {#m2 due:2027-01-15}\n\n- [/] Set up Tauri project {#t1 priority:high due:2026-12-05}\n  Scaffold the app",
    );
  });

  describe("placeTask (drag and drop)", () => {
    const TEXT = `## A {#m1}

- [ ] a {#t1}
- [ ] b {#t2}
  - [ ] b1
- [ ] c {#t3}

## B {#m2}

- [ ] d {#t4}
`;
    const order = (r: Roadmap, m: number) => r.milestones[m].items.flatMap((i) => (i.kind === "task" ? [i.id] : []));

    it("moves a task before or after another one, keeping its subtasks", () => {
      const r = parseRoadmap(TEXT);
      expect(order(placeTask(r, "t1", { milestoneId: "m1", after: "t3" }), 0)).toEqual(["t2", "t3", "t1"]);
      expect(order(placeTask(r, "t3", { milestoneId: "m1", before: "t1" }), 0)).toEqual(["t3", "t1", "t2"]);
      const down = serializeRoadmap(placeTask(r, "t2", { milestoneId: "m1", after: "t3" }));
      expect(down).toBe(`## A {#m1}

- [ ] a {#t1}
- [ ] c {#t3}
- [ ] b {#t2}
  - [ ] b1

## B {#m2}

- [ ] d {#t4}
`);
    });

    it("moves a task into another milestone, before a task or at the end", () => {
      const r = parseRoadmap(TEXT);
      const before = placeTask(r, "t2", { milestoneId: "m2", before: "t4" });
      expect([order(before, 0), order(before, 1)]).toEqual([["t1", "t3"], ["t2", "t4"]]);
      const end = placeTask(r, "t1", { milestoneId: "m2" });
      expect(order(end, 1)).toEqual(["t4", "t1"]);
      expect(serializeRoadmap(end)).toBe(`## A {#m1}

- [ ] b {#t2}
  - [ ] b1
- [ ] c {#t3}

## B {#m2}

- [ ] d {#t4}
- [ ] a {#t1}
`);
    });

    it("changes nothing when the task lands where it is", () => {
      const r = parseRoadmap(TEXT);
      expect(placeTask(r, "t2", { milestoneId: "m1", after: "t1" })).toBe(r);
      expect(placeTask(r, "t2", { milestoneId: "m1", before: "t3" })).toBe(r);
      expect(placeTask(r, "t3", { milestoneId: "m1" })).toBe(r);
      expect(placeTask(r, "t2", { milestoneId: "m1", before: "t2" })).toBe(r);
    });

    it("refuses an anchor from another milestone", () => {
      expect(() => placeTask(parseRoadmap(TEXT), "t1", { milestoneId: "m2", before: "t3" })).toThrow();
    });
  });

  it("reorders subtasks and leaves description lines alone", () => {
    const text = `- [ ] t {#t1}
  Note
  - [ ] one
  - [ ] two
  - [x] three
`;
    const wrap = `## A {#m1}

${text}`;
    const r = parseRoadmap(wrap);
    const titles = (x: Roadmap) => subtasks(findTask(x, "t1")!.task).map((s) => s.title);
    expect(titles(moveSubtask(r, "t1", 0, 2))).toEqual(["two", "three", "one"]);
    expect(titles(moveSubtask(r, "t1", 2, 0))).toEqual(["three", "one", "two"]);
    expect(serializeRoadmap(moveSubtask(r, "t1", 2, 1))).toBe(`## A {#m1}

- [ ] t {#t1}
  Note
  - [ ] one
  - [x] three
  - [ ] two
`);
    expect(moveSubtask(r, "t1", 1, 1)).toBe(r);
  });

  it("adds, then removes, subtasks", () => {
    let r = addSubtask(parseRoadmap(SPEC), "t1", "Bundle fonts");
    expect(serializeRoadmap(r)).toContain("  - [ ] Add Tailwind and design tokens\n  - [ ] Bundle fonts\n");
    r = addSubtask(r, "t2", "Folder picker");
    expect(serializeRoadmap(r)).toContain("- [ ] Add Project modal {#t2 priority:medium}\n  - [ ] Folder picker\n");
    r = removeSubtask(r, "t1", 0);
    expect(serializeRoadmap(r)).not.toContain("Init Tauri 2 app");
  });

  it("sets a description, keeping subtasks after it", () => {
    let r = setTaskDescription(parseRoadmap(SPEC), "t1", "Line one\nLine two");
    expect(serializeRoadmap(r)).toContain("{#t1 priority:high due:2026-12-05}\n  Line one\n  Line two\n  - [x] Init");
    r = setTaskDescription(r, "t2", "Pick a folder");
    expect(serializeRoadmap(r)).toContain("{#t2 priority:medium}\n  Pick a folder\n");
    r = setTaskDescription(r, "t1", "");
    expect(taskDescription(task(r, "t1"))).toBe("");
  });

  it("assigns missing IDs after the highest used one", () => {
    const r = assignIds(parseRoadmap(MESSY));
    expect(r.milestones.map((m) => m.id)).toEqual(["m1", "m2"]);
    const ids = allTasks(r).map((t) => t.id);
    expect(ids).toEqual(["t1", "t2", "t5", "t6", "t7", "t3", "t4"]);
  });

  it("writes output that parses back to the same model", () => {
    let r = parseRoadmap(MESSY);
    r = assignIds(r);
    r = updateTask(r, "t2", { status: "done", tags: ["writing"] });
    r = addTask(r, "m2", { title: "Print copies", due: "2027-04-01" }).roadmap;
    const text = serializeRoadmap(r);
    const again = parseRoadmap(text);
    expect(again.issues).toEqual([]);
    expect(serializeRoadmap(again)).toBe(text);
    expect(allTasks(again).map((t) => [t.id, t.title, t.status, t.tags, t.due])).toEqual(
      allTasks(r).map((t) => [t.id, t.title, t.status, t.tags, t.due]),
    );
  });
});
