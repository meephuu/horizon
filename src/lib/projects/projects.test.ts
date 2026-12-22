import { describe, expect, it } from "vitest";
import { isReadOnly, parseRoadmap } from "@/lib/roadmap";
import { timeAgo } from "@/lib/dates";
import {
  editProjectJson,
  folderName,
  loadProject,
  newProjectMeta,
  newRoadmapText,
  nextFreeColor,
  normalizePath,
  parseProjectMeta,
  reorderPaths,
  samePath,
  type ProjectFiles,
} from "./model";
import {
  dueSoon,
  focusMilestone,
  focusProject,
  lastActiveAt,
  milestoneProgress,
  milestoneStart,
  milestoneTimeline,
  nextTasks,
  openTaskCount,
  paceText,
} from "./summary";

const ROADMAP = `# Roadmap

## Done one {#m1 status:done due:2026-11-14}

- [x] Old {#t1}

## v0.1 {#m2 status:active due:2026-12-20}

- [x] A {#t2}
- [/] B {#t3}
- [ ] C {#t4 priority:low due:2026-12-05}
- [ ] D {#t5 priority:high due:2026-12-30}
- [-] E {#t6}

## Side {#m3 status:active}

- [ ] F {#t7}

## Later {#m4 due:2026-12-08}
`;

const files = (over: Partial<ProjectFiles> = {}): ProjectFiles => ({
  folderExists: true,
  projectJson: JSON.stringify({ name: "Horizon", color: "gold", type: "uni", createdAt: "2026-11-01T10:00:00Z" }),
  roadmap: ROADMAP,
  roadmapModified: 1000,
  ...over,
});

describe("paths", () => {
  it("normalizes Windows paths", () => {
    expect(normalizePath("D:\\Work\\horizon\\")).toBe("D:/Work/horizon");
    expect(normalizePath("D:\\")).toBe("D:/");
    expect(samePath("d:\\work\\Horizon", "D:/Work/horizon/")).toBe(true);
    expect(folderName("D:\\Work\\thesis-rag")).toBe("thesis-rag");
  });

  it("reorders the listed projects and leaves the others where they are", () => {
    expect(reorderPaths(["a", "b", "c"], ["c", "a", "b"])).toEqual(["c", "a", "b"]);
    // "x" is archived, so the sidebar doesn't know about it.
    expect(reorderPaths(["a", "x", "b", "c"], ["b", "c", "a"])).toEqual(["b", "x", "c", "a"]);
    expect(reorderPaths(["a", "b"], ["gone", "b", "a"])).toEqual(["b", "a"]);
  });
});

describe("project.json", () => {
  it("fills in missing fields and keeps unknown ones", () => {
    const meta = parseProjectMeta('{"name":"X","color":"teal","future":1}', "D:/p/x");
    expect(meta).toMatchObject({ name: "X", color: "ember", type: "code", status: "active", future: 1 });
  });

  it("uses the folder name when there is no name", () => {
    expect(parseProjectMeta("{}", "D:/p/photo-zine").name).toBe("photo-zine");
  });

  it("reports broken JSON as a problem, not a crash", () => {
    const p = loadProject("D:/p/x", files({ projectJson: "{ nope" }));
    expect(p.problem?.kind).toBe("bad-project-json");
    expect(p.meta.name).toBe("x");
  });

  it("reports a missing folder, a missing roadmap and roadmap errors", () => {
    expect(loadProject("D:/gone", files({ folderExists: false })).problem).toEqual({ kind: "missing-folder" });
    expect(loadProject("D:/p", files({ projectJson: null })).problem).toEqual({ kind: "not-set-up" });
    expect(loadProject("D:/p", files({ roadmap: null })).problem).toEqual({ kind: "missing-roadmap" });
    const bad = loadProject("D:/p", files({ roadmap: "## A {#m1}\n- [ ] a {#t1}\n- [ ] b {#t1}\n" }));
    expect(bad.problem).toMatchObject({ kind: "roadmap-error", issue: { line: 3 } });
    expect(bad.roadmap).not.toBeNull();
  });

  it("changes only the given fields, in place", () => {
    const text = '{\n  "name": "Old",\n  "future": [1],\n  "description": "x",\n  "claude": { "rule": true, "extra": 1 }\n}\n';
    const out = editProjectJson(text, { name: "New", description: undefined, deadline: "2027-02-01", claude: { hooks: true } });
    expect(JSON.parse(out)).toEqual({ name: "New", future: [1], claude: { rule: true, extra: 1, hooks: true }, deadline: "2027-02-01" });
    expect(Object.keys(JSON.parse(out))).toEqual(["name", "future", "claude", "deadline"]);
    expect(out.endsWith("}\n")).toBe(true);
  });

  it("keeps CRLF and refuses broken JSON", () => {
    expect(editProjectJson('{\r\n  "name": "A"\r\n}\r\n', { status: "paused" })).toBe('{\r\n  "name": "A",\r\n  "status": "paused"\r\n}\r\n');
    expect(() => editProjectJson("{ nope", { name: "A" })).toThrow();
    expect(() => editProjectJson("[]", { name: "A" })).toThrow();
  });
});

describe("new projects", () => {
  it("picks the first unused colour", () => {
    expect(nextFreeColor([])).toBe("ember");
    expect(nextFreeColor(["ember", "crimson"])).toBe("gold");
  });

  it("writes a roadmap Horizon can read, with one active milestone", () => {
    const r = parseRoadmap(newRoadmapText("2026-12-04"));
    expect(r.issues).toEqual([]);
    expect(isReadOnly(r)).toBe(false);
    expect(r.milestones.map((m) => [m.id, m.title, m.status, m.start])).toEqual([["m1", "v0.1", "active", "2026-12-04"]]);
  });

  it("builds project.json", () => {
    const meta = newProjectMeta({ name: " Zine ", type: "creative", color: "wine" }, "id-1", new Date("2026-12-04T09:30:12.345Z"));
    expect(meta).toMatchObject({ id: "id-1", name: "Zine", status: "active", createdAt: "2026-12-04T09:30:12Z" });
  });
});

describe("dashboard numbers", () => {
  const project = loadProject("D:/p/horizon", files());
  const r = project.roadmap!;

  it("counts open tasks across the roadmap", () => {
    expect(openTaskCount(r)).toBe(4);
  });

  it("focuses the active milestone due soonest, undated last", () => {
    expect(focusMilestone(r)?.id).toBe("m2");
  });

  it("leaves cancelled tasks out of progress", () => {
    expect(milestoneProgress(focusMilestone(r)!)).toEqual({ done: 1, total: 4, percent: 25 });
  });

  it("starts the horizon line at start:, else the previous due date, else the project's creation day", () => {
    const m2 = r.milestones[1];
    expect(milestoneStart(r, m2, project.meta.createdAt)).toBe("2026-11-14");
    expect(milestoneStart(r, { ...m2, start: "2026-11-20" }, project.meta.createdAt)).toBe("2026-11-20");
    expect(milestoneStart(r, r.milestones[0], project.meta.createdAt)).toBe("2026-11-01");
  });

  it("works out the timeline and pace", () => {
    const t = milestoneTimeline(r, r.milestones[1], project.meta.createdAt, "2026-12-01")!;
    expect(t.spanDays).toBe(36);
    expect(t.daysLeft).toBe(19);
    expect(t.weekTicks).toEqual([7, 14, 21, 28, 35]);
    expect(t.elapsed).toBeCloseTo(17 / 36);
    expect(paceText(t.aheadBy)).toBe("About 1 task behind pace");
    expect(paceText(0.3)).toBe("On pace");
    expect(paceText(2)).toBe("About 2 tasks ahead of pace");
    expect(milestoneTimeline(r, r.milestones[2], project.meta.createdAt, "2026-12-01")).toBeNull();
  });

  it("lists next tasks: in progress first, then todo by priority", () => {
    expect(nextTasks(r.milestones[1], 3).map((t) => t.id)).toEqual(["t3", "t5", "t4"]);
  });

  it("lists what's due in the next 7 days, overdue included", () => {
    const due = dueSoon([project], "2026-12-06");
    expect(due.map((d) => [d.kind, d.title, d.inDays])).toEqual([
      ["task", "C", -1],
      ["milestone", "Later", 2],
    ]);
  });

  it("picks the most recently changed active project, with or without an active milestone", () => {
    const other = { ...loadProject("D:/p/b", files({ roadmap: "## A {#m1}\n" })), roadmapModified: 5000 };
    const paused = { ...project, path: "D:/p/c", roadmapModified: 9000, meta: { ...project.meta, status: "paused" as const } };
    expect(focusProject([project, other, paused])?.path).toBe("D:/p/b");
  });

  it("knows when a project last saw work: roadmap, log or commit", () => {
    const p = { ...project, roadmapModified: 1000 };
    const edit = (t: number) => ({ t, type: "file_changed" });
    expect(lastActiveAt(p)).toBe(1000);
    expect(lastActiveAt(p, [edit(500), edit(3000)], [{ time: 2000 }])).toBe(3000);
    expect(lastActiveAt(p, [edit(500)], [{ time: 4000 }, { time: 100 }])).toBe(4000);
    expect(lastActiveAt({ ...p, roadmapModified: null }, [], [])).toBeNull();
  });

  it("doesn't count only opening or closing a Claude session as work", () => {
    const p = { ...project, roadmapModified: 1000 };
    const session = [{ t: 5000, type: "session_start" }, { t: 6000, type: "session_end" }];
    expect(lastActiveAt(p, session)).toBe(1000);
    expect(lastActiveAt(p, [session[0], { t: 5500, type: "task_status" }, session[1]])).toBe(5500);
  });

  it("picks the focus project by when it last saw work, if told", () => {
    const other = { ...loadProject("D:/p/b", files({ roadmap: "## A {#m1 status:active}\n- [ ] T\n" })), roadmapModified: 1 };
    const recent = (p: { path: string }) => (p.path === "D:/p/b" ? 99_999_999_999_999 : 1);
    expect(focusProject([project, other], recent)?.path).toBe("D:/p/b");
  });
});

describe("timeAgo", () => {
  const now = new Date(2026, 11, 4, 15, 0).getTime();
  it("reads naturally", () => {
    expect(timeAgo(now - 30_000, now)).toBe("just now");
    expect(timeAgo(now - 14 * 60_000, now)).toBe("14 min ago");
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe("3h ago");
    expect(timeAgo(new Date(2026, 11, 3, 20, 0).getTime(), now)).toBe("Yesterday");
    expect(timeAgo(new Date(2026, 10, 30).getTime(), now)).toBe("4d ago");
    expect(timeAgo(new Date(2026, 10, 2).getTime(), now)).toBe("Nov 2");
  });
});
