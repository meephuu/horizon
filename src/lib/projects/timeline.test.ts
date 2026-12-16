import { describe, expect, it } from "vitest";
import { parseLog } from "./activity";
import { liveSessionRow, projectsTimeline, rangeStart, sessions, taskLine, timeline, weekStats, type Commit } from "./timeline";

/** Local time on a day in Dec 2026 (Dec 7 is a Monday). */
const at = (day: number, h = 10, m = 0) => new Date(2026, 11, day, h, m).getTime();
const log = (...events: Record<string, unknown>[]) =>
  parseLog(events.map(({ t, ...e }) => JSON.stringify({ ts: new Date(t as number).toISOString(), ...e })).join("\n"));

const SESSION = [
  { t: at(7, 14, 2), source: "claude", type: "session_start", sessionId: "s1" },
  { t: at(7, 14, 2), source: "claude", type: "session_start", sessionId: "empty" },
  { t: at(7, 14, 3), source: "claude", type: "task_status", sessionId: "s1", taskId: "t1", title: "Parser", from: "todo", to: "in_progress" },
  { t: at(7, 14, 5), source: "claude", type: "file_changed", sessionId: "s1", path: "src/parse.ts", added: 40, removed: 2 },
  { t: at(7, 14, 6), source: "claude", type: "file_changed", sessionId: "s1", path: "src/parse.ts", added: 2, removed: 1 },
  { t: at(7, 14, 7), source: "claude", type: "file_changed", sessionId: "s1", path: "README.md" },
  { t: at(7, 14, 9), source: "claude", type: "subtask_done", sessionId: "s1", taskId: "t1", title: "Parser", subtask: "Headings" },
  { t: at(7, 14, 40), source: "claude", type: "session_end", sessionId: "s1" },
  { t: at(7, 14, 40), source: "claude", type: "session_end", sessionId: "empty" },
];

describe("sessions", () => {
  it("summarises a session and drops empty ones", () => {
    const [s, ...rest] = sessions(log(...SESSION), at(7, 15));
    expect(rest).toEqual([]);
    expect(s).toMatchObject({ id: "s1", start: at(7, 14, 2), end: at(7, 14, 40), live: false, focus: "Parser", taskCount: 1 });
    expect(s.files).toEqual([
      { path: "src/parse.ts", edits: 2, added: 42, removed: 3 },
      { path: "README.md", edits: 1 },
    ]);
    expect(s.tasks.map((l) => `${l.verb} ${l.subject}${l.after ? ` ${l.after}` : ""}`)).toEqual(["ticked Headings in Parser", "started Parser"]);
  });

  it("finds the live session for the banner", () => {
    const events = log(...SESSION.filter((e) => e.type !== "session_end"));
    const live = liveSessionRow(events, at(7, 14, 20));
    expect(live).toMatchObject({ id: "s1", live: true, end: at(7, 14, 20) });
    expect(liveSessionRow(log(...SESSION), at(7, 15))).toBeNull();
  });
});

describe("timeline", () => {
  const commits: Commit[] = [{ hash: "abc", short: "abc", time: at(7, 13, 40), author: "Me", subject: "Parse", files: 3, added: 10, removed: 1 }];
  const events = log(
    ...SESSION,
    { t: at(7, 13, 10), source: "user", type: "task_status", taskId: "t2", title: "Spec", from: "todo", to: "done" },
    { t: at(6, 18, 0), source: "user", type: "task_edited", taskId: "t3", title: "Drawer", fields: ["description"] },
    { t: at(6, 18, 1), source: "user", type: "task_edited", taskId: "t3", title: "Drawer", fields: ["description"] },
    { t: at(6, 18, 2), source: "user", type: "task_edited", taskId: "t3", title: "Drawer", fields: ["priority"] },
    { t: at(1, 9, 0), source: "user", type: "task_added", taskId: "t4", title: "Old", milestone: "v0.1" },
  );

  it("groups by day, newest first, with session changes inside the session", () => {
    const days = timeline(events, commits, at(7, 15), rangeStart(at(7, 15), 14), "all");
    expect(days.map((d) => d.day)).toEqual(["2026-12-07", "2026-12-06", "2026-12-01"]);
    expect(days[0].rows.map((r) => r.kind)).toEqual(["session", "commit", "event"]);
    // Three edits in a row: the two description saves fold into one.
    expect(days[1].rows.map((r) => (r.kind === "event" ? r.line.verb : r.kind))).toEqual(["changed the priority of", "changed the description of"]);
  });

  it("filters by who, and keeps to the range", () => {
    const kinds = (f: "claude" | "user" | "git") => timeline(events, commits, at(7, 15), rangeStart(at(7, 15), 6), f).flatMap((d) => d.rows.map((r) => r.kind));
    expect(kinds("claude")).toEqual(["session"]);
    expect(kinds("git")).toEqual(["commit"]);
    expect(kinds("user")).toEqual(["event", "event", "event"]); // Dec 1 is outside the last 6 days
  });
});

describe("projectsTimeline", () => {
  it("merges projects by day, newest first, each row with its project", () => {
    const a = log({ t: at(7, 9), source: "user", type: "task_added", taskId: "t1", title: "A1", milestone: "M" });
    const b = log(
      { t: at(7, 11), source: "user", type: "task_added", taskId: "t1", title: "B1", milestone: "M" },
      { t: at(5, 11), source: "user", type: "task_added", taskId: "t2", title: "B2", milestone: "M" },
    );
    const commit: Commit = { hash: "c", short: "c", time: at(7, 10), author: "Me", subject: "Fix", files: 1, added: 1, removed: 0 };
    const days = projectsTimeline(
      [
        { path: "A", events: a, commits: [commit] },
        { path: "B", events: b, commits: [] },
      ],
      at(7, 15),
      rangeStart(at(7, 15), 14),
      "all",
    );
    expect(days.map((d) => d.day)).toEqual(["2026-12-07", "2026-12-05"]);
    expect(days[0].rows.map((r) => `${r.path}:${r.row.kind}`)).toEqual(["B:event", "A:commit", "A:event"]);
  });
});

describe("taskLine", () => {
  it("words milestone changes", () => {
    const [due, status, renamed] = log(
      { t: at(7), source: "user", type: "milestone_changed", title: "v0.1", change: "due", from: "2026-12-10", to: "2026-12-20" },
      { t: at(7), source: "user", type: "milestone_changed", title: "v0.2", change: "status", from: "planned", to: "active" },
      { t: at(7), source: "user", type: "milestone_changed", title: "New", change: "renamed", from: "Old", to: "New" },
    ).map((e) => taskLine(e)!);
    expect(`${due.verb} ${due.subject} ${due.after}`).toBe("set the due date of v0.1 to Dec 20");
    expect(`${status.verb} ${status.subject} ${status.after}`).toBe("set v0.2 to active");
    expect(`${renamed.verb} ${renamed.subject} ${renamed.after}`).toBe("renamed milestone Old to New");
  });
});

describe("weekStats", () => {
  it("adds up this week's sessions, tasks and files", () => {
    const events = log(
      ...SESSION,
      { t: at(8, 9), source: "user", type: "task_status", taskId: "t2", title: "Spec", from: "todo", to: "done" },
      { t: at(5, 9), source: "user", type: "task_status", taskId: "t5", title: "Last week", from: "todo", to: "done" },
    );
    const w = weekStats(events, at(9, 12));
    expect(w.start).toBe(at(7, 0));
    expect(w.sessions).toBe(1);
    expect(w.claudeMs).toBe(38 * 60_000);
    expect(w.perDay).toEqual([38, 0, 0, 0, 0, 0, 0]);
    expect(w.done).toEqual({ claude: 0, user: 1 });
    expect(w.files).toBe(2);
    expect(w.topFiles[0]).toEqual({ path: "src/parse.ts", edits: 2 });
  });

  it("ranks files edited as often by lines changed", () => {
    const events = log(
      { t: at(7, 9), source: "claude", type: "file_changed", sessionId: "s", path: "a.md", added: 1, removed: 0 },
      { t: at(7, 9), source: "claude", type: "file_changed", sessionId: "s", path: "z.ts", added: 80, removed: 3 },
      { t: at(7, 9), source: "claude", type: "file_changed", sessionId: "s", path: "m.ts" },
    );
    expect(weekStats(events, at(7, 12)).topFiles.map((f) => f.path)).toEqual(["z.ts", "a.md", "m.ts"]);
  });
});
