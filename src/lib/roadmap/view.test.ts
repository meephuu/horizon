import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTERS,
  allTags,
  boardView,
  cleanTag,
  cleanTitle,
  defaultOpenMilestones,
  filtersActive,
  milestoneView,
  parseRoadmap,
  removeMilestone,
  resolveTask,
  serializeRoadmap,
  updateMilestone,
  updateTask,
  withMilestoneId,
  withTaskId,
  withTaskIds,
  type TaskFilters,
} from "./index";

const TODAY = "2026-12-04";

const TEXT = `# Roadmap

## v0.1 {#m1 status:active}

- [/] Parser {#t1 priority:high due:2026-12-01 tags:parser}
  Reads roadmap.md into milestones.
  - [x] Headings
  - [ ] Keep unknown lines
- [ ] List view {#t2 due:2026-12-07 tags:ui}
- [x] Palette {#t3 tags:design,ui}
- [-] Glass cards {#t4 priority:low}
- [ ] Added by hand

## Later

Some notes.
- [ ] Board {#t5 priority:low due:2026-12-20}
`;

const r = parseRoadmap(TEXT);
const ids = (entries: { task: { id?: string; title: string } }[]) => entries.map((e) => e.task.id ?? e.task.title);
const view = (f: Partial<TaskFilters>, index = 0) => milestoneView(r, index, { ...DEFAULT_FILTERS, ...f }, TODAY);

describe("milestoneView", () => {
  it("folds done tasks and hides cancelled ones by default", () => {
    const v = view({});
    expect(ids(v.shown)).toEqual(["t1", "t2", "Added by hand"]);
    expect(ids(v.folded)).toEqual(["t3"]);
    expect(v.total).toBe(4);
  });

  it("shows everything in file order when Hide done is off and cancelled are shown", () => {
    const v = view({ hideDone: false, showCancelled: true });
    expect(ids(v.shown)).toEqual(["t1", "t2", "t3", "t4", "Added by hand"]);
    expect(v.folded).toEqual([]);
  });

  it("searches titles, IDs, tags, descriptions and subtasks", () => {
    expect(ids(view({ search: "LIST", hideDone: false }).shown)).toEqual(["t2"]);
    expect(ids(view({ search: "#t3", hideDone: false }).shown)).toEqual(["t3"]);
    expect(ids(view({ search: "design", hideDone: false }).shown)).toEqual(["t3"]);
    expect(ids(view({ search: "milestones" }).shown)).toEqual(["t1"]);
    expect(ids(view({ search: "unknown lines" }).shown)).toEqual(["t1"]);
  });

  it("filters by priority (no priority means medium) and tag", () => {
    expect(ids(view({ priorities: ["medium"] }).shown)).toEqual(["t2", "Added by hand"]);
    expect(ids(view({ priorities: ["high", "low"], showCancelled: true }).shown)).toEqual(["t1", "t4"]);
    expect(ids(view({ tags: ["ui"], hideDone: false }).shown)).toEqual(["t2", "t3"]);
  });

  it("filters by due date", () => {
    expect(ids(view({ due: "overdue" }).shown)).toEqual(["t1"]);
    expect(ids(view({ due: "week" }).shown)).toEqual(["t2"]);
    expect(ids(view({ due: "has-due" }).shown)).toEqual(["t1", "t2"]);
    expect(ids(view({ due: "week" }, 1).shown)).toEqual([]);
  });

  it("knows when filters are on", () => {
    expect(filtersActive(DEFAULT_FILTERS)).toBe(false);
    expect(filtersActive({ ...DEFAULT_FILTERS, hideDone: false })).toBe(false);
    expect(filtersActive({ ...DEFAULT_FILTERS, search: " x " })).toBe(true);
    expect(filtersActive({ ...DEFAULT_FILTERS, due: "week" })).toBe(true);
  });
});

describe("boardView", () => {
  const board = (f: Partial<TaskFilters>, index = 0) => {
    const v = boardView(r, index, { ...DEFAULT_FILTERS, ...f }, TODAY);
    return { todo: ids(v.todo), in_progress: ids(v.in_progress), done: ids(v.done) };
  };

  it("puts tasks in their status column, in file order", () => {
    expect(board({})).toEqual({ todo: ["t2", "Added by hand"], in_progress: ["t1"], done: ["t3"] });
  });

  it("shows cancelled tasks in Done only when asked", () => {
    expect(board({ showCancelled: true }).done).toEqual(["t3", "t4"]);
  });

  it("uses the same filters as the List", () => {
    expect(board({ tags: ["ui"] })).toEqual({ todo: ["t2"], in_progress: [], done: ["t3"] });
    expect(board({}, 1)).toEqual({ todo: ["t5"], in_progress: [], done: [] });
  });
});

describe("references to tasks", () => {
  const handRef = view({}).shown[2].ref;

  it("finds tasks by ID or, without one, by position", () => {
    expect(resolveTask(r, { id: "t5", milestone: 0, item: 0 })?.task.title).toBe("Board");
    expect(handRef.id).toBeUndefined();
    expect(resolveTask(r, handRef)?.task.title).toBe("Added by hand");
    expect(resolveTask(r, { milestone: 0, item: 0 })).toBeUndefined();
  });

  it("assigns IDs before editing a task that has none", () => {
    const edited = withTaskId(r, handRef, (x, id) => updateTask(x, id, { status: "done" }));
    const out = serializeRoadmap(edited);
    expect(out).toContain("- [x] Added by hand {#t6}");
    expect(out).toContain("## Later {#m2}");
  });

  it("assigns IDs for several references at once", () => {
    const t1 = view({}).shown[0].ref;
    const edited = withTaskIds(r, [handRef, t1, undefined], (x, got) => {
      expect(got).toEqual(["t6", "t1", undefined]);
      return x;
    });
    expect(serializeRoadmap(edited)).toContain("- [ ] Added by hand {#t6}");
    expect(withTaskIds(r, [t1], (x) => x)).toBe(r);
  });

  it("does the same for milestones", () => {
    const edited = withMilestoneId(r, 1, (x, id) => updateMilestone(x, id, { status: "planned" }));
    expect(serializeRoadmap(edited)).toContain("## Later {#m2 status:planned}");
    expect(() => withMilestoneId(r, 5, (x) => x)).toThrow();
  });
});

describe("helpers", () => {
  it("lists tags", () => expect(allTags(r)).toEqual(["design", "parser", "ui"]));

  it("opens active milestones, or the first one", () => {
    expect([...defaultOpenMilestones(r)]).toEqual([0]);
    expect([...defaultOpenMilestones(parseRoadmap("## A\n\n## B\n"))]).toEqual([0]);
  });

  it("cleans titles and tags", () => {
    expect(cleanTitle("  Fix\n the   bug ")).toBe("Fix the bug");
    expect(cleanTag(" needs review, ")).toBe("needs-review");
    expect(cleanTag("{x}")).toBe("x");
  });

  it("removes a milestone and leaves the other lines alone", () => {
    const text = "# R\n\n## A {#m1}\n\n- [ ] a {#t1}\n\n## B {#m2}\n\n## C {#m3}\n\n- [ ] c {#t2}\n";
    expect(serializeRoadmap(removeMilestone(parseRoadmap(text), "m2"))).toBe(
      "# R\n\n## A {#m1}\n\n- [ ] a {#t1}\n\n## C {#m3}\n\n- [ ] c {#t2}\n",
    );
  });

  it("removing the last milestone leaves no blank line at the end", () => {
    const text = "# R\n\n## A {#m1}\n\n- [ ] a {#t1}\n\n## B {#m2}\n";
    expect(serializeRoadmap(removeMilestone(parseRoadmap(text), "m2"))).toBe("# R\n\n## A {#m1}\n\n- [ ] a {#t1}\n");
  });
});
