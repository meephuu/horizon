import { describe, expect, it } from "vitest";
import { parseRoadmap } from "@/lib/roadmap";
import type { Project, ProjectMeta } from "./model";
import { myTaskKey, myTasks } from "./myTasks";

const project = (name: string, roadmap: string | null, status: ProjectMeta["status"] = "active"): Project => ({
  path: `C:/${name}`,
  meta: { version: 1, id: name, name, color: "ember", type: "code", status, createdAt: "", claude: { rule: false, hooks: false } },
  roadmap: roadmap === null ? null : parseRoadmap(roadmap),
  roadmapText: roadmap,
  roadmapModified: null,
  problem: null,
});

const A = project(
  "A",
  `## One {#m1 status:done}

- [ ] Left over {#t1}
- [x] Done {#t2}

## Two {#m2 status:active}

- [ ] Todo {#t3}
- [/] Doing {#t4}
- [-] Cancelled {#t5}
- [/] Also doing {#t6}
`,
);

describe("myTasks", () => {
  it("lists in-progress tasks first, then todo, each in roadmap order", () => {
    const [g] = myTasks([A]);
    expect(g.tasks.map((t) => t.task.id)).toEqual(["t4", "t6", "t1", "t3"]);
    expect(g.inProgress).toBe(2);
    expect(g.tasks[2].milestone.title).toBe("One");
    expect(g.tasks[0].ref).toMatchObject({ id: "t4", milestone: 1 });
  });

  it("leaves out paused, done and archived projects, unreadable roadmaps and nothing-open projects", () => {
    const groups = myTasks([
      project("P", "## X\n\n- [ ] T {#t1}\n", "paused"),
      project("D", "## X\n\n- [ ] T {#t1}\n", "done"),
      project("N", null),
      project("E", "## X\n\n- [x] T {#t1}\n"),
      A,
    ]);
    expect(groups.map((g) => g.project.meta.name)).toEqual(["A"]);
  });

  it("keeps a task ticked on the page in its place", () => {
    const [g] = myTasks([A], new Set([myTaskKey("C:/A", "t2")]));
    expect(g.tasks.map((t) => t.task.id)).toEqual(["t4", "t6", "t1", "t2", "t3"]);
    expect(myTasks([project("E", "## X\n\n- [x] T {#t1}\n")], new Set([myTaskKey("C:/E", "t1")]))).toHaveLength(1);
  });
});
