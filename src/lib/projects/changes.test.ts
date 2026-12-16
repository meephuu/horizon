import { describe, expect, it } from "vitest";
import { parseRoadmap } from "@/lib/roadmap";
import { changedTaskKeys, liveSession, logLines, roadmapChanges, SESSION_STALE_MS } from "./changes";

const BASE = `# Roadmap

## v0.1 {#m1 status:active due:2026-12-20}
- [ ] Set up the project {#t1 priority:high}
  - [ ] Install Tauri
  - [ ] Add Tailwind
- [/] Write the parser {#t2}
  Reads roadmap.md.
- [ ] Old task {#t3}

## v0.2 {#m2}
- [ ] Chat panel {#t4}
`;

const changes = (before: string, after: string) => roadmapChanges(parseRoadmap(before), parseRoadmap(after));

describe("roadmapChanges", () => {
  it("finds nothing when only the order changed", () => {
    const reordered = BASE.replace("- [ ] Old task {#t3}\n", "").replace("- [ ] Set up the project", "- [ ] Old task {#t3}\n- [ ] Set up the project");
    expect(changes(BASE, BASE)).toEqual([]);
    expect(changes(BASE, reordered)).toEqual([]);
  });

  it("reports status changes, ticked subtasks and edits", () => {
    const after = BASE.replace("- [/] Write the parser {#t2}", "- [x] Write the parser {#t2}")
      .replace("  - [ ] Install Tauri", "  - [x] Install Tauri")
      .replace("{#t1 priority:high}", "{#t1 priority:low due:2026-12-10}")
      .replace("  Reads roadmap.md.", "  Reads and writes roadmap.md.");
    expect(changes(BASE, after)).toEqual([
      { type: "subtask_done", taskId: "t1", title: "Set up the project", subtask: "Install Tauri" },
      { type: "task_edited", taskId: "t1", title: "Set up the project", fields: ["priority", "due"] },
      { type: "task_status", taskId: "t2", title: "Write the parser", from: "in_progress", to: "done" },
      { type: "task_edited", taskId: "t2", title: "Write the parser", fields: ["description"] },
    ]);
  });

  it("treats unticking, adding or renaming subtasks as an edit", () => {
    const after = BASE.replace("  - [ ] Add Tailwind", "  - [ ] Add Tailwind 4\n  - [ ] Add shadcn");
    expect(changes(BASE, after)).toEqual([{ type: "task_edited", taskId: "t1", title: "Set up the project", fields: ["subtasks"] }]);
  });

  it("reports added, deleted and moved tasks", () => {
    const after = BASE.replace("- [ ] Old task {#t3}\n", "- [ ] Brand new task\n").replace("- [ ] Chat panel {#t4}\n", "").replace(
      "## v0.2 {#m2}\n",
      "## v0.2 {#m2}\n- [ ] Chat panel {#t4}\n",
    );
    const moved = after.replace("- [ ] Chat panel {#t4}\n", "").replace("- [ ] Brand new task\n", "- [ ] Brand new task\n- [ ] Chat panel {#t4}\n");
    expect(changes(BASE, moved)).toEqual([
      { type: "task_added", taskId: undefined, title: "Brand new task", milestone: "v0.1" },
      { type: "task_edited", taskId: "t4", title: "Chat panel", fields: ["milestone"] },
      { type: "task_deleted", taskId: "t3", title: "Old task" },
    ]);
  });

  it("doesn't count a task getting its ID as a delete plus an add", () => {
    const claude = BASE.replace("- [ ] Old task {#t3}\n", "- [ ] Old task {#t3}\n- [ ] Added by Claude\n");
    const saved = claude.replace("- [ ] Added by Claude", "- [x] Added by Claude {#t5}");
    expect(changes(claude, saved)).toEqual([{ type: "task_status", taskId: "t5", title: "Added by Claude", from: "todo", to: "done" }]);
  });

  it("doesn't count a milestone getting its ID as its tasks moving", () => {
    // Claude adds a milestone without an ID; Horizon's next save gives it and its tasks IDs (seen in pvz 2026-12-16).
    const claude = BASE + "\n## Zombies {status:done}\n- [x] Conehead\n- [ ] Buckethead\n";
    const saved = BASE + "\n## Zombies {#m3 status:done}\n- [x] Conehead {#t5}\n- [x] Buckethead {#t6}\n";
    expect(changes(claude, saved)).toEqual([{ type: "task_status", taskId: "t6", title: "Buckethead", from: "todo", to: "done" }]);
  });

  it("reports milestone changes", () => {
    const after = BASE.replace("## v0.1 {#m1 status:active due:2026-12-20}", "## v0.1 MVP {#m1 status:done due:2026-12-20}")
      .replace("## v0.2 {#m2}\n- [ ] Chat panel {#t4}\n", "")
      .concat("\n## v0.3 {#m3}\n");
    expect(changes(BASE, after).filter((c) => c.type === "milestone_changed")).toEqual([
      { type: "milestone_changed", milestoneId: "m1", title: "v0.1 MVP", change: "renamed", from: "v0.1", to: "v0.1 MVP" },
      { type: "milestone_changed", milestoneId: "m1", title: "v0.1 MVP", change: "status", from: "active", to: "done" },
      { type: "milestone_changed", milestoneId: "m3", title: "v0.3", change: "added" },
      { type: "milestone_changed", milestoneId: "m2", title: "v0.2", change: "removed" },
    ]);
  });

  it("logs nothing while the file has errors or is missing", () => {
    const broken = BASE.replace("- [ ] Chat panel {#t4}", "- [ ] Chat panel {#t1}");
    expect(parseRoadmap(broken).issues.some((i) => i.severity === "error")).toBe(true);
    expect(changes(BASE, broken)).toEqual([]);
    expect(roadmapChanges(null, parseRoadmap(BASE))).toEqual([]);
  });
});

describe("changedTaskKeys / logLines", () => {
  it("lists the tasks to flash and writes one JSON line per change", () => {
    const list = changes(BASE, BASE.replace("- [ ] Old task {#t3}\n", "- [x] Old task {#t3}\n- [ ] No ID yet\n").replace("- [ ] Chat panel {#t4}\n", ""));
    expect([...changedTaskKeys(list)].sort()).toEqual(["t3", "title:No ID yet"]);
    const lines = logLines(list.slice(0, 1), "claude", new Date("2026-12-06T16:00:00Z"), "abc");
    expect(lines).toEqual(['{"ts":"2026-12-06T16:00:00.000Z","source":"claude","type":"task_added","title":"No ID yet","milestone":"v0.1","sessionId":"abc"}']);
  });
});

describe("liveSession", () => {
  const now = new Date("2026-12-06T16:00:00Z");
  const ev = (type: string, id: string, ts: string) => JSON.stringify({ ts, source: "claude", type, sessionId: id });

  it("finds the most recent session that hasn't ended", () => {
    const log = [
      ev("session_start", "a", "2026-12-06T15:00:00Z"),
      ev("session_start", "b", "2026-12-06T15:00:00Z"),
      ev("file_changed", "a", "2026-12-06T15:10:00Z"),
      ev("session_end", "b", "2026-12-06T15:20:00Z"),
      "not json",
      "",
    ].join("\n");
    expect(liveSession(log, now)).toBe("a");
    expect(liveSession(log + "\n" + ev("session_end", "a", "2026-12-06T15:30:00Z"), now)).toBeNull();
  });

  it("ignores a session that never ended long ago, and user events", () => {
    const old = new Date(now.getTime() - SESSION_STALE_MS - 1000).toISOString();
    expect(liveSession(ev("session_start", "a", old), now)).toBeNull();
    expect(liveSession(JSON.stringify({ ts: now.toISOString(), source: "user", type: "task_added", sessionId: "x" }), now)).toBeNull();
    expect(liveSession("", now)).toBeNull();
  });

  it("counts a resumed session as live again", () => {
    const log = [ev("session_start", "a", "2026-12-06T15:00:00Z"), ev("session_end", "a", "2026-12-06T15:10:00Z"), ev("session_start", "a", "2026-12-06T15:20:00Z")].join("\n");
    expect(liveSession(log, now)).toBe("a");
  });
});
