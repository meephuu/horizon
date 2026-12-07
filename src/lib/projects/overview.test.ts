import { describe, expect, it } from "vitest";
import { parseRoadmap } from "@/lib/roadmap";
import { parseLog } from "./activity";
import { claudeOnIt, finishForecast, nextUp, overviewMilestone, sessionCard, statusCounts } from "./overview";

const r = parseRoadmap(`# Roadmap

## Done one {#m1 status:done due:2026-11-14}

- [x] Old {#t1}

## v0.1 {#m2 status:active due:2026-12-20}

- [x] A {#t2}
- [/] B {#t3 priority:low}
- [ ] C {#t4 due:2026-12-12}
- [ ] D {#t5 priority:high}
- [ ] E {#t6 due:2026-12-09}
- [ ] F {#t7}
- [-] G {#t8}
- [x] H {#t9}
`);
const CREATED = "2026-11-01T10:00:00Z";

/** Local time on a day in Dec 2026. */
const at = (day: number, h = 10, m = 0) => new Date(2026, 11, day, h, m).getTime();
const log = (...events: Record<string, unknown>[]) =>
  parseLog(events.map(({ t, ...e }) => JSON.stringify({ ts: new Date(t as number).toISOString(), ...e })).join("\n"));

describe("overview", () => {
  it("shows the picked milestone, else the focus one, else the first not done", () => {
    expect(overviewMilestone(r)).toBe(1);
    expect(overviewMilestone(r, 0)).toBe(0);
    expect(overviewMilestone(r, 7)).toBe(1);
    const planned = parseRoadmap("## Done {status:done}\n\n## Next\n");
    expect(overviewMilestone(planned)).toBe(1);
    expect(overviewMilestone(parseRoadmap("## Done {status:done}\n"))).toBe(0);
    expect(overviewMilestone(parseRoadmap("# Roadmap\n"))).toBe(-1);
  });

  it("counts tasks per status without cancelled ones", () => {
    expect(statusCounts(r.milestones[1])).toEqual({ done: 2, inProgress: 1, todo: 4 });
  });

  it("forecasts the finish from the rate since the milestone started", () => {
    // Starts Nov 14 (the previous due date); 2 of 7 done in 20 days → 5 left at 0.1 a day = 50 days.
    expect(finishForecast(r, r.milestones[1], CREATED, "2026-12-04")).toBe("2027-01-23");
    expect(finishForecast(r, r.milestones[1], CREATED, "2026-11-14")).toBeNull();
    expect(finishForecast(r, r.milestones[0], CREATED, "2026-12-04")).toBeNull();
    const none = parseRoadmap("## A {status:active}\n\n- [ ] X\n");
    expect(finishForecast(none, none.milestones[0], CREATED, "2026-12-04")).toBeNull();
  });

  it("lists next up: in progress, then priority, then due date, then file order", () => {
    const { shown, more } = nextUp(r, 1, 3);
    expect(shown.map((e) => e.task.id)).toEqual(["t3", "t5", "t6"]);
    expect(more).toBe(2);
    expect(nextUp(r, 1, 10).shown.map((e) => e.task.id)).toEqual(["t3", "t5", "t6", "t4", "t7"]);
    expect(shown[0].ref).toMatchObject({ id: "t3", milestone: 1 });
  });
});

const SESSION = [
  { t: at(7, 14, 0), source: "claude", type: "session_start", sessionId: "s1" },
  { t: at(7, 14, 1), source: "claude", type: "task_status", sessionId: "s1", taskId: "t3", title: "B", from: "todo", to: "in_progress" },
  { t: at(7, 14, 2), source: "claude", type: "task_status", sessionId: "s1", taskId: "t4", title: "C", from: "todo", to: "in_progress" },
  { t: at(7, 14, 3), source: "claude", type: "file_changed", sessionId: "s1", path: "a.ts" },
  { t: at(7, 14, 9), source: "claude", type: "task_status", sessionId: "s1", taskId: "t4", title: "C", from: "in_progress", to: "done" },
  { t: at(7, 14, 9), source: "claude", type: "subtask_done", sessionId: "s1", title: "F", subtask: "One" },
];

describe("Claude session card", () => {
  it("picks the live session and counts the tasks it completed", () => {
    const card = sessionCard(log(...SESSION), at(7, 14, 20))!;
    expect(card.session).toMatchObject({ id: "s1", live: true, focusTask: { id: "t3", title: "B" } });
    expect(card.completed).toBe(1);
  });

  it("falls back to the session that ended last", () => {
    const old = [
      { t: at(5, 9), source: "claude", type: "session_start", sessionId: "old" },
      { t: at(5, 9, 5), source: "claude", type: "file_changed", sessionId: "old", path: "b.ts" },
      { t: at(5, 10), source: "claude", type: "session_end", sessionId: "old" },
    ];
    const ended = [...SESSION, { t: at(7, 15), source: "claude", type: "session_end", sessionId: "s1" }];
    expect(sessionCard(log(...old, ...ended), at(7, 18))?.session.id).toBe("s1");
    expect(sessionCard(log(...old), at(7, 18))?.session).toMatchObject({ id: "old", live: false });
    expect(sessionCard([], at(7, 18))).toBeNull();
  });

  it("knows which tasks Claude is on right now", () => {
    const onIt = claudeOnIt(log(...SESSION), at(7, 14, 20));
    expect(onIt({ id: "t3", title: "B" })).toBe(true);
    expect(onIt({ id: "t4", title: "C" })).toBe(false); // finished in the session
    expect(onIt({ id: "t7", title: "F" })).toBe(true); // ticked, logged by title
    expect(onIt({ id: "t5", title: "D" })).toBe(false);
    expect(claudeOnIt(log(...SESSION), at(8, 14))({ id: "t3", title: "B" })).toBe(false); // stale by then
  });
});
