import { describe, expect, it } from "vitest";
import { activityItems, chartMax, completedPerWeek, durationText, parseLog, recentActivity, taskHistory, weekStart } from "./activity";

const line = (o: Record<string, unknown>) => JSON.stringify(o);
/** Local time on a day in Dec 2026 (Dec 7 is a Monday). */
const at = (day: number, h = 10, m = 0) => new Date(2026, 11, day, h, m).getTime();
const iso = (ms: number) => new Date(ms).toISOString();

describe("parseLog", () => {
  it("skips broken lines and sorts by time", () => {
    const text = [
      line({ ts: iso(at(7, 11)), source: "user", type: "task_added", taskId: "t2", title: "B" }),
      "{not json",
      line({ ts: "yesterday", source: "user", type: "task_added" }),
      line({ ts: iso(at(7, 9)), source: "robot", type: "task_added" }),
      line({ ts: iso(at(7, 10)), source: "claude", type: "task_status", taskId: "t1", title: "A", from: "todo", to: "done", extra: 1 }),
      "",
    ].join("\n");
    const events = parseLog(text);
    expect(events.map((e) => e.taskId)).toEqual(["t1", "t2"]);
    expect(events[0]).toMatchObject({ source: "claude", type: "task_status", to: "done" });
  });
});

describe("activityItems", () => {
  const P = "C:/p";

  it("makes one row per task change and one per Claude session", () => {
    const events = parseLog(
      [
        line({ ts: iso(at(7, 9, 0)), source: "claude", type: "session_start", sessionId: "s1", how: "startup" }),
        line({ ts: iso(at(7, 9, 0)), source: "claude", type: "session_start", sessionId: "s2", how: "startup" }),
        line({ ts: iso(at(7, 9, 5)), source: "claude", type: "file_changed", sessionId: "s1", path: "src/a.ts" }),
        line({ ts: iso(at(7, 9, 6)), source: "claude", type: "file_changed", sessionId: "s1", path: "src/a.ts" }),
        line({ ts: iso(at(7, 9, 7)), source: "claude", type: "file_changed", sessionId: "s1", path: "src/b.ts" }),
        line({ ts: iso(at(7, 9, 8)), source: "claude", type: "subtask_done", sessionId: "s1", taskId: "t1", title: "Parser", subtask: "Headings" }),
        line({ ts: iso(at(7, 9, 9)), source: "claude", type: "task_edited", sessionId: "s1", taskId: "t1", title: "Parser", fields: ["description"] }),
        line({ ts: iso(at(7, 9, 41)), source: "claude", type: "session_end", sessionId: "s1", how: "other" }),
        line({ ts: iso(at(7, 9, 41)), source: "claude", type: "session_end", sessionId: "s2", how: "other" }),
        line({ ts: iso(at(7, 10)), source: "user", type: "task_status", taskId: "t1", title: "Parser", from: "in_progress", to: "done" }),
      ].join("\n"),
    );
    const rows = activityItems(events, P, at(7, 12));
    expect(rows.map((r) => [r.verb, r.subject, r.source])).toEqual([
      ["Completed", "Parser", "user"],
      ["Session", "41 min, 2 files", "claude"],
      ["Ticked", "Headings", "claude"],
    ]);
    expect(rows[0].task).toEqual({ id: "t1", title: "Parser" });
    expect(rows[2].context).toBe("Parser");
  });

  it("shows a live session as Working, and an old one with no end as ended", () => {
    const events = parseLog(
      [
        line({ ts: iso(at(7, 9)), source: "claude", type: "session_start", sessionId: "live" }),
        line({ ts: iso(at(7, 9, 20)), source: "claude", type: "file_changed", sessionId: "live", path: "a" }),
        line({ ts: iso(at(1, 9)), source: "claude", type: "session_start", sessionId: "old" }),
        line({ ts: iso(at(1, 9, 30)), source: "claude", type: "file_changed", sessionId: "old", path: "a" }),
      ].join("\n"),
    );
    const rows = activityItems(events, P, at(7, 9, 30));
    expect(rows.map((r) => [r.verb, r.subject, r.live ?? false])).toEqual([
      ["Working", "30 min, 1 file", true],
      ["Session", "30 min, 1 file", false],
    ]);
  });

  it("words status changes and milestones", () => {
    const ev = (o: Record<string, unknown>) => line({ ts: iso(at(7)), source: "user", ...o });
    const rows = activityItems(
      parseLog(
        [
          ev({ type: "task_status", title: "A", from: "in_progress", to: "todo" }),
          ev({ type: "task_status", title: "B", from: "done", to: "todo" }),
          ev({ type: "task_status", title: "C", from: "todo", to: "in_progress" }),
          ev({ type: "task_deleted", title: "D" }),
          ev({ type: "milestone_changed", title: "v0.2", change: "status", from: "planned", to: "active" }),
          ev({ type: "milestone_changed", title: "v0.3", change: "renamed", from: "v0.3 old", to: "v0.3" }),
        ].join("\n"),
      ),
      P,
      at(8),
    );
    expect(rows.map((r) => `${r.verb} ${r.subject}`)).toEqual([
      "Moved back to Todo A",
      "Reopened B",
      "Started C",
      "Deleted D",
      "Set v0.2 to active",
      "Renamed milestone v0.3 old → v0.3",
    ]);
  });
});

describe("recentActivity", () => {
  it("merges projects, filters by who and keeps the newest", () => {
    const a = parseLog(line({ ts: iso(at(7, 9)), source: "user", type: "task_added", title: "A" }));
    const b = parseLog(
      [
        line({ ts: iso(at(7, 10)), source: "claude", type: "task_added", title: "B" }),
        line({ ts: iso(at(7, 11)), source: "user", type: "task_added", title: "C" }),
      ].join("\n"),
    );
    const logs = [
      { path: "a", events: a },
      { path: "b", events: b },
    ];
    expect(recentActivity(logs, at(8), "all", 2).map((r) => r.subject)).toEqual(["C", "B"]);
    expect(recentActivity(logs, at(8), "user", 8).map((r) => `${r.path}:${r.subject}`)).toEqual(["b:C", "a:A"]);
    expect(recentActivity(logs, at(8), "claude", 8).map((r) => r.subject)).toEqual(["B"]);
  });

  it("puts commits in All and Git, not in You or Claude", () => {
    const logs = [{ path: "a", events: parseLog(line({ ts: iso(at(7, 9)), source: "user", type: "task_added", title: "A" })) }];
    const commits = [{ path: "b", commits: [{ short: "abc1234", time: at(7, 12), author: "Phu", subject: "Fix the sun" }] }];
    const all = recentActivity(logs, at(8), "all", 8, commits);
    expect(all.map((r) => r.subject)).toEqual(["Fix the sun", "A"]);
    expect(all[0]).toMatchObject({ kind: "commit", verb: "Commit", context: "abc1234", by: "Phu", path: "b" });
    expect(recentActivity(logs, at(8), "git", 8, commits).map((r) => r.subject)).toEqual(["Fix the sun"]);
    expect(recentActivity(logs, at(8), "user", 8, commits).map((r) => r.subject)).toEqual(["A"]);
    expect(recentActivity(logs, at(8), "claude", 8, commits)).toEqual([]);
  });
});

describe("completedPerWeek", () => {
  it("starts weeks on Monday", () => {
    expect(weekStart(at(13, 23))).toBe(at(7, 0)); // Sunday → the Monday before
    expect(weekStart(at(7, 0))).toBe(at(7, 0));
  });

  it("counts each task once, in the week it was last done, by who did it", () => {
    const done = (day: number, source: string, title: string, to = "done") =>
      line({ ts: iso(at(day)), source, type: "task_status", title, from: "todo", to });
    const events = parseLog(
      [
        done(1, "claude", "A"), // last week
        done(8, "user", "B"),
        done(8, "user", "C"),
        done(8, "user", "C", "todo"), // unticked again: doesn't count
        done(2, "user", "D"),
        done(9, "claude", "D"), // done again this week: counts once, this week, for Claude
        done(-60, "user", "E"), // too old
      ].join("\n"),
    );
    const weeks = completedPerWeek([{ path: "p", events }], at(10), 3);
    expect(weeks).toEqual([
      { start: new Date(2026, 10, 23).getTime(), claude: 0, user: 0 },
      { start: new Date(2026, 10, 30).getTime(), claude: 1, user: 0 },
      { start: at(7, 0), claude: 1, user: 1 },
    ]);
  });

  it("picks a y-axis top that splits into whole quarters", () => {
    expect(chartMax([{ start: 0, claude: 0, user: 0 }])).toBe(4);
    expect(chartMax([{ start: 0, claude: 5, user: 9 }])).toBe(12);
  });
});

describe("taskHistory", () => {
  it("matches by ID, falls back to the title, and folds repeated edits", () => {
    const ev = (min: number, o: Record<string, unknown>) => line({ ts: iso(at(7, 9, min)), ...o });
    const events = parseLog(
      [
        ev(0, { source: "claude", type: "task_added", title: "Parser" }), // before it had an ID
        ev(1, { source: "claude", type: "task_status", taskId: "t1", title: "Parser", from: "todo", to: "in_progress" }),
        ev(2, { source: "user", type: "task_edited", taskId: "t1", title: "Parser", fields: ["description"] }),
        ev(3, { source: "user", type: "task_edited", taskId: "t1", title: "Parser", fields: ["description"] }),
        ev(4, { source: "user", type: "task_edited", taskId: "t1", title: "Parser", fields: ["due", "tags", "priority"] }),
        ev(5, { source: "claude", type: "subtask_done", taskId: "t1", title: "Parser", subtask: "Headings" }),
        ev(6, { source: "user", type: "task_added", taskId: "t9", title: "Parser" }), // another task, same title
      ].join("\n"),
    );
    expect(taskHistory(events, { id: "t1", title: "Parser" }).map((h) => `${h.source} ${h.text}${h.detail ? ` ${h.detail}` : ""}`)).toEqual([
      "claude ticked Headings",
      "user changed the due date, the tags and the priority",
      "user changed the description",
      "claude set status to In progress",
      "claude created this task",
    ]);
  });
});

describe("durationText", () => {
  it("reads like the mockup", () => {
    expect(durationText(20_000)).toBe("under 1 min");
    expect(durationText(41 * 60_000)).toBe("41 min");
    expect(durationText(125 * 60_000)).toBe("2h 5m");
  });
});
