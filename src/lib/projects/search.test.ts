import { describe, expect, it } from "vitest";
import { parseRoadmap } from "@/lib/roadmap";
import type { Project, ProjectMeta } from "./model";
import { search } from "./search";

const project = (name: string, roadmap: string | null, status: ProjectMeta["status"] = "active"): Project => ({
  path: `C:/${name}`,
  meta: { version: 1, id: name, name, color: "ember", type: "code", status, createdAt: "", claude: { rule: false, hooks: false } },
  roadmap: roadmap === null ? null : parseRoadmap(roadmap),
  roadmapText: roadmap,
  roadmapModified: null,
  problem: null,
});

const horizon = project(
  "Horizon",
  `## v0.1 {#m1 status:active}

- [x] Parser for roadmap.md {#t1}
- [ ] Write the release notes {#t2}
- [/] Roadmap parser tests {#t3}
`,
);
const garden = project("Garden planner", "## A\n\n- [ ] Parse seed list {#t1}\n");
const old = project("Old parser", "## A\n\n- [ ] Parser thing {#t1}\n", "archived");

describe("search", () => {
  it("finds nothing for an empty query", () => {
    expect(search([horizon], "  ")).toEqual({ projects: [], tasks: [] });
  });

  it("finds projects by name, archived left out", () => {
    expect(search([horizon, garden, old], "PLAN").projects.map((p) => p.meta.name)).toEqual(["Garden planner"]);
    expect(search([horizon, garden, old], "parser").projects).toEqual([]);
  });

  it("finds tasks with every word, open first, then titles that start with the query", () => {
    const hits = search([horizon, garden, old], "parse").tasks;
    expect(hits.map((h) => `${h.project.meta.name}:${h.task.id}`)).toEqual(["Horizon:t3", "Garden planner:t1", "Horizon:t1"]);
    expect(hits[0].milestone.title).toBe("v0.1");
    expect(search([horizon], "parser roadmap").tasks.map((h) => h.task.id)).toEqual(["t3", "t1"]);
  });

  it("caps the task list", () => {
    expect(search([horizon], "r", 2).tasks).toHaveLength(2);
  });
});
