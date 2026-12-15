// Tasks completed per week, Claude vs you (design/dashboard-v4.html). Claude is the solid ember line
// with the eclipse fill under it; you are the dashed grey line, so the two never rely on colour alone.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { shortDate, toISODate } from "@/lib/dates";
import { chartMax, completedPerWeek, type WeekCount } from "@/lib/projects/activity";
import type { Project } from "@/lib/projects/model";
import { useActivity } from "@/store/activity";

const WEEKS = 13;
// Plot padding: room for the y labels (left) and the week labels (bottom).
const L = 26;
const R = 6;
const T = 8;
const B = 22;

/** Straight segments with slightly rounded corners at each point (as in the mockup). */
function roundedLine(pts: [number, number][], r = 7): string {
  if (pts.length === 0) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    const l1 = Math.hypot(x - px, y - py);
    const l2 = Math.hypot(nx - x, ny - y);
    const k = Math.min(r, l1 / 2, l2 / 2);
    if (k === 0) {
      d += `L${x},${y}`;
      continue;
    }
    d += `L${x - ((x - px) / l1) * k},${y - ((y - py) / l1) * k}Q${x},${y} ${x + ((nx - x) / l2) * k},${y + ((ny - y) / l2) * k}`;
  }
  const last = pts[pts.length - 1];
  return pts.length > 1 ? `${d}L${last[0]},${last[1]}` : d;
}

const weekLabel = (w: WeekCount, last: boolean) => (last ? "This wk" : shortDate(toISODate(new Date(w.start))));
const weekName = (w: WeekCount, last: boolean) => (last ? "This week" : `Week of ${shortDate(toISODate(new Date(w.start)))}`);

/** Width and height of an element, kept up to date. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** `quiet`: nothing done yet, so no crosshair, dots or tooltip (the card shows a line over the faint chart instead). */
function Chart({ weeks, quiet = false }: { weeks: WeekCount[]; quiet?: boolean }) {
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const fillId = `fill-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  const n = weeks.length;
  const lastIndex = n - 1;
  const shown = hover ?? lastIndex; // resting state: this week
  const yMax = chartMax(weeks);
  const ticks = [0, 1, 2, 3, 4].map((i) => (yMax / 4) * i);

  const x = (i: number) => L + ((W - L - R) * i) / Math.max(1, n - 1);
  const y = (v: number) => T + (H - T - B) * (1 - v / yMax);
  const claude = weeks.map((wk, i): [number, number] => [x(i), y(wk.claude)]);
  const you = weeks.map((wk, i): [number, number] => [x(i), y(wk.user)]);
  const claudeLine = roundedLine(claude);
  const area = `${claudeLine}L${x(lastIndex)},${y(0)}L${x(0)},${y(0)}Z`;
  const cur = weeks[shown];

  const onMove = (e: React.MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (n - 1));
    setHover(Math.max(0, Math.min(lastIndex, i)));
  };

  return (
    <div ref={ref} className="relative mt-3 min-h-[210px] flex-1" aria-hidden="true">
      {W > 0 && H > 0 && (
        <>
          <svg width={W} height={H} className="absolute inset-0">
            <defs>
              {/* Eclipse ramp: ember at the line, through crimson and wine, into the dark (DESIGN.md). */}
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FFC174" stopOpacity=".30" />
                <stop offset=".15" stopColor="#E16235" stopOpacity=".38" />
                <stop offset=".45" stopColor="#A12032" stopOpacity=".32" />
                <stop offset=".75" stopColor="#7A1240" stopOpacity=".18" />
                <stop offset="1" stopColor="#7A1240" stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--border)" />
                <text x={L - 8} y={y(t) + 3.5} textAnchor="end" fill="var(--subtle)" fontSize="11" className="font-mono">
                  {t}
                </text>
              </g>
            ))}
            {weeks.map((wk, i) =>
              i % 2 === 0 || i === lastIndex ? (
                // Every other week, and always this week; skip the one before "This wk" so they don't touch.
                i === lastIndex - 1 ? null : (
                  <text key={wk.start} x={x(i)} y={H - 4} textAnchor={i === lastIndex ? "end" : i === 0 ? "start" : "middle"} fill="var(--subtle)" fontSize="11">
                    {weekLabel(wk, i === lastIndex)}
                  </text>
                )
              ) : null,
            )}
            <path d={area} fill={`url(#${fillId})`} />
            <path d={roundedLine(you)} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="4 4" strokeLinejoin="round" />
            <path d={claudeLine} fill="none" stroke="var(--ember)" strokeWidth="2" strokeLinejoin="round" />
            {!quiet && (
              <>
                <line x1={x(shown)} x2={x(shown)} y1={T} y2={y(0)} stroke="var(--muted-foreground)" strokeDasharray="2 3" />
                <circle cx={x(shown)} cy={y(cur.user)} r="3.5" fill="var(--background)" stroke="var(--muted-foreground)" strokeWidth="1.5" />
                <circle cx={x(shown)} cy={y(cur.claude)} r="4" fill="var(--background)" stroke="var(--ember)" strokeWidth="2" />
                <rect x={L} y={0} width={Math.max(0, W - L - R)} height={H} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
              </>
            )}
          </svg>
          {!quiet && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 rounded-sm border border-border-strong bg-popover px-2.5 py-1.5 text-2xs whitespace-nowrap"
              style={{
                left: Math.min(Math.max(x(shown), 70), W - 70),
                top: Math.max(y(Math.max(cur.claude, cur.user)) - 52, -6),
              }}
            >
              <p className="text-subtle">{weekName(cur, shown === lastIndex)}</p>
              <p className="mt-0.5">
                <span className="text-ember">Claude</span> <span className="tnum">{cur.claude}</span>
                <span className="mx-1.5 text-subtle">·</span>
                <span className="text-muted-foreground">You</span> <span className="tnum">{cur.user}</span>
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CompletedCard({ projects, now }: { projects: Project[]; now: number }) {
  const logs = useActivity((s) => s.logs);
  // Weeks only change at midnight on Monday; recount when the logs change or the day does.
  const day = toISODate(new Date(now));
  const weeks = useMemo(
    () => completedPerWeek(projects.flatMap((p) => (logs[p.path] ? [{ path: p.path, events: logs[p.path]! }] : [])), Date.now(), WEEKS),
    [projects, logs, day],
  );
  const total = weeks.reduce((sum, w) => sum + w.claude + w.user, 0);
  const totalClaude = weeks.reduce((sum, w) => sum + w.claude, 0);

  return (
    <section className="card flex min-h-[300px] flex-col p-4 min-[1180px]:col-span-8" aria-labelledby="chart-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="chart-title" className="text-sm font-semibold">
            Tasks completed
          </h2>
          <p className="mt-0.5 text-2xs text-subtle">
            {total ? (
              <>
                <span className="tnum">{total}</span> task{total === 1 ? "" : "s"} across all projects in {WEEKS} weeks
              </>
            ) : (
              `None yet in the last ${WEEKS} weeks`
            )}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 text-2xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded bg-ember" />
              Claude
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t border-dashed border-muted-foreground" />
              You
            </span>
          </div>
          <span className="text-2xs text-subtle">Last {WEEKS} weeks</span>
        </div>
      </div>
      {total ? (
        <Chart weeks={weeks} />
      ) : (
        // Nothing done yet: the empty chart stays (faint), so the card keeps its shape, with one line over it.
        <div className="relative flex flex-1 flex-col">
          <div className="flex flex-1 flex-col opacity-35">
            <Chart weeks={weeks} quiet />
          </div>
          <p className="absolute inset-0 grid place-items-center px-6 text-center text-xs text-subtle">
            Each week's finished tasks show up here, yours and Claude's.
          </p>
        </div>
      )}
      <table className="sr-only">
        <caption>
          Tasks completed per week, last {WEEKS} weeks: {totalClaude} by Claude, {total - totalClaude} by you
        </caption>
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">Claude</th>
            <th scope="col">You</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, i) => (
            <tr key={w.start}>
              <th scope="row">{weekName(w, i === weeks.length - 1)}</th>
              <td>{w.claude}</td>
              <td>{w.user}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
