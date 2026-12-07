// Dates in roadmap.md are plain local days (YYYY-MM-DD), so all day maths here uses local midnight.

const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Local date as YYYY-MM-DD. */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const todayISO = (): string => toISODate(new Date());

/** Local midnight of a YYYY-MM-DD day, in ms. */
export function dayMs(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** Whole days from `a` to `b` (negative when b is earlier). */
export function daysBetween(a: string, b: string): number {
  return Math.round((dayMs(b) - dayMs(a)) / DAY_MS);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return toISODate(new Date(y, m - 1, d + days));
}

/** "Dec 20" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** { month: "DEC", day: "03" } for the Due soon list. */
export function dateBadge(iso: string): { month: string; day: string } {
  const [, m, d] = iso.split("-").map(Number);
  return { month: MONTHS[m - 1].toUpperCase(), day: pad(d) };
}

/** "Tue, 1 Dec 2026" */
export function longDate(d: Date): string {
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function greeting(d: Date): string {
  const h = d.getHours();
  if (h < 5) return "Good evening";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** "just now", "14 min ago", "3h ago", "Yesterday", "4d ago", "Nov 2" */
export function timeAgo(ms: number, now: number = Date.now()): string {
  const min = Math.floor((now - ms) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const days = daysBetween(toISODate(new Date(ms)), toISODate(new Date(now)));
  if (days === 0) return `${Math.floor(min / 60)}h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return shortDate(toISODate(new Date(ms)));
}

/** timeAgo for narrow columns: "now", "14 min", "3h", "Yesterday", "4d", "Nov 2" */
export function shortAgo(ms: number, now: number = Date.now()): string {
  const text = timeAgo(ms, now);
  return text === "just now" ? "now" : text.replace(/ ago$/, "");
}
