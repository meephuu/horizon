import { describe, expect, it } from "vitest";
import { parseRoadmap } from "@/lib/roadmap";
import type { LogEvent } from "./activity";
import { axisPercent, roadmapTimeline } from "./roadmapTimeline";

const TODAY = "2026-12-23";
const at = (day: string) => new Date(`${day}T12:00:00`).getTime();
const line = (text: string, events: LogEvent[] = [], today = TODAY) => roadmapTimeline(parseRoadmap(text), events, "2026-11-20T08:00:00Z", today);

describe("roadmapTimeline", () => {
  it("uses start and due where they are", () => {
    const t = line("## A {#m1 status:done start:2026-11-20 due:2026-12-01}\n## B {#m2 status:active start:2026-12-02 due:2027-01-10}\n## C {#m3 start:2027-01-11 due:2027-01-20}\n");
    expect(t.bars).toEqual([
      { index: 0, start: "2026-11-20", end: "2026-12-01", open: false },
      { index: 1, start: "2026-12-02", end: "2027-01-10", open: false },
      { index: 2, start: "2027-01-11", end: "2027-01-20", open: false },
    ]);
    expect(t.undated).toEqual([]);
    expect(t.from < "2026-11-20" && t.to > "2027-01-20").toBe(true);
  });

  it("runs an active milestone without a due date, or past it, up to today", () => {
    expect(line("## A {#m1 status:active start:2026-12-02}\n").bars[0]).toEqual({ index: 0, start: "2026-12-02", end: TODAY, open: true });
    expect(line("## A {#m1 status:active start:2026-12-02 due:2026-12-10}\n").bars[0]).toMatchObject({ end: TODAY, open: true });
    // No start either: since the project was added.
    expect(line("## A {#m1 status:active}\n").bars[0].start).toBe("2026-11-20");
  });

  it("takes a finished milestone's dates from the log", () => {
    const events: LogEvent[] = [
      { t: at("2026-12-03"), source: "user", type: "task_status", taskId: "t1", from: "todo", to: "in_progress" },
      { t: at("2026-12-05"), source: "claude", type: "task_status", taskId: "t1", from: "in_progress", to: "done" },
      { t: at("2026-12-09"), source: "user", type: "task_status", taskId: "t9", from: "todo", to: "done" },
    ];
    const text = "## A {#m1 status:done}\n- [x] T {#t1}\n";
    expect(line(text, events).bars[0]).toEqual({ index: 0, start: "2026-12-03", end: "2026-12-05", open: false });
    const marked: LogEvent = { t: at("2026-12-07"), source: "user", type: "milestone_changed", title: "A", change: "status", from: "active", to: "done" };
    expect(line(text, [...events, marked]).bars[0].end).toBe("2026-12-07");
  });

  it("ends a finished milestone where the next one started when nothing else is known", () => {
    const t = line("## A {#m1 status:done start:2026-12-01}\n## B {#m2 status:done start:2026-12-04}\n## C {#m3 status:active start:2026-12-07}\n");
    expect(t.bars.map((b) => [b.start, b.end])).toEqual([
      ["2026-12-01", "2026-12-04"],
      ["2026-12-04", "2026-12-07"],
      ["2026-12-07", TODAY],
    ]);
  });

  it("fades out a finished milestone that has only a start, never past today", () => {
    expect(line("## A {#m1 status:done start:2026-12-01}\n").bars[0]).toEqual({ index: 0, start: "2026-12-01", end: "2026-12-15", open: true });
    expect(line("## A {#m1 status:done start:2026-12-20}\n").bars[0]).toMatchObject({ end: TODAY, open: true });
  });

  it("lists milestones it can't place", () => {
    const t = line("## A {#m1 status:active start:2026-12-02}\n## Someday {#m2 status:planned}\n## Old {#m3 status:done}\n");
    expect(t.undated).toEqual([1, 2]);
  });

  it("always shows at least four weeks, with today on it", () => {
    const t = line("## A {#m1 status:active start:2026-12-22}\n");
    expect(axisPercent(t, TODAY)).toBeGreaterThan(0);
    expect(axisPercent(t, t.from)).toBe(0);
    expect(axisPercent(t, t.to, true)).toBe(100);
    expect(t.ticks.length).toBeGreaterThanOrEqual(4);
    // Mondays.
    expect(new Date(at(t.ticks[0].date)).getDay()).toBe(1);
  });

  it("labels months on a long axis, a dozen at most", () => {
    const months = line("## A {#m1 status:active start:2026-06-10 due:2027-02-20}\n").ticks;
    expect(months.map((x) => x.label)).toEqual(["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan 2027", "Feb"]);
    expect(line("## A {#m1 status:active start:2022-06-10}\n").ticks.length).toBeLessThanOrEqual(12);
  });
});
