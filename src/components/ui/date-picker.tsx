import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { addDays, toISODate, todayISO } from "@/lib/dates";
import { Popover, PopoverContent, PopoverTrigger } from "./menu";

// Horizon's own date picker (the native one doesn't follow DESIGN.md): a month grid that starts on Monday,
// like the Tasks completed weeks. The picked day is a warm off-white block; today has a small ember dot,
// like the sun on the horizon line. Dates are plain local days (YYYY-MM-DD).

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];

/** "Dec 17", or "Dec 17, 2027" outside this year. */
export function dateLabel(iso: string, today: string = todayISO()): string {
  const [y, m, d] = parts(iso);
  const label = `${SHORT_MONTHS[m - 1]} ${d}`;
  return y === parts(today)[0] ? label : `${label}, ${y}`;
}

/** The 42 days (6 weeks, Monday first) shown for a month. */
function monthGrid(year: number, month: number): string[] {
  const first = new Date(year, month, 1);
  const back = (first.getDay() + 6) % 7;
  const start = toISODate(new Date(year, month, 1 - back));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** Same day of the month `delta` months away, kept inside that month (Jan 31 + 1 → Feb 28). */
function addMonths(iso: string, delta: number): string {
  const [y, m, d] = parts(iso);
  const last = new Date(y, m - 1 + delta + 1, 0).getDate();
  return toISODate(new Date(y, m - 1 + delta, Math.min(d, last)));
}

/** Next Monday (a week from today when today is Monday). */
function nextMonday(today: string): string {
  const [y, m, d] = parts(today);
  const day = new Date(y, m - 1, d).getDay();
  return addDays(today, ((8 - day) % 7) || 7);
}

/**
 * For a popover's `onOpenAutoFocus`: puts keyboard focus on the calendar's picked day (or today) instead of
 * the first button, so the arrow keys work straight away.
 */
export function focusCalendarDay(e: Event) {
  e.preventDefault();
  (e.target as HTMLElement | null)?.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus();
}

export function Calendar({
  value,
  onSelect,
  onClear,
}: {
  value?: string;
  onSelect: (iso: string) => void;
  /** Shows "Clear" when given and there's a value. */
  onClear?: () => void;
}) {
  const today = todayISO();
  /** The day that has keyboard focus; its month is the one shown. */
  const [focused, setFocused] = React.useState(value ?? today);
  const [y, m] = parts(focused);
  const days = monthGrid(y, m - 1);
  const grid = React.useRef<HTMLDivElement>(null);
  const moved = React.useRef(false);

  // After the arrow keys (or Page Up / Down) move to another day, possibly in another month, focus it.
  React.useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focused}"]`)?.focus();
  }, [focused]);

  const move = (iso: string) => {
    moved.current = true;
    setFocused(iso);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const [fy, fm, fd] = parts(focused);
    const weekday = (new Date(fy, fm - 1, fd).getDay() + 6) % 7;
    const step: Record<string, () => string> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      PageUp: () => addMonths(focused, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focused, e.shiftKey ? 12 : 1),
      Home: () => addDays(focused, -weekday),
      End: () => addDays(focused, 6 - weekday),
    };
    const next = step[e.key];
    if (!next) return;
    e.preventDefault();
    move(next());
  };

  const quick = (label: string, iso: string) => (
    <button
      type="button"
      className="h-6 rounded-xs border border-border px-2 text-2xs whitespace-nowrap text-muted-foreground transition-colors hover:border-border-strong hover:bg-muted hover:text-foreground"
      title={dateLabel(iso, today)}
      onClick={() => onSelect(iso)}
    >
      {label}
    </button>
  );

  return (
    <div className="w-[244px] select-none">
      <div className="flex items-center justify-between pb-2">
        <span className="pl-1 text-sm font-semibold" aria-live="polite">
          {MONTHS[m - 1]} <span className="tnum font-normal text-muted-foreground">{y}</span>
        </span>
        <span className="flex">
          {([
            [-1, "Previous month", ChevronLeft],
            [1, "Next month", ChevronRight],
          ] as const).map(([delta, label, Icon]) => (
            <button
              key={delta}
              type="button"
              aria-label={label}
              className="grid size-7 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setFocused(addMonths(focused, delta))}
            >
              <Icon className="size-4" strokeWidth={1.75} />
            </button>
          ))}
        </span>
      </div>

      <div ref={grid} role="grid" aria-label={`${MONTHS[m - 1]} ${y}`} onKeyDown={onKeyDown}>
        <div role="row" className="grid grid-cols-7 pb-1">
          {WEEKDAYS.map((d) => (
            <span key={d} role="columnheader" className="grid h-6 place-items-center text-2xs text-subtle">
              {d}
            </span>
          ))}
        </div>
        {[0, 1, 2, 3, 4, 5].map((week) => (
          <div role="row" key={week} className="grid grid-cols-7 gap-y-0.5">
            {days.slice(week * 7, week * 7 + 7).map((iso) => {
              const day = parts(iso)[2];
              const inMonth = parts(iso)[1] === m;
              const selected = iso === value;
              const isToday = iso === today;
              return (
                <button
                  key={iso}
                  type="button"
                  role="gridcell"
                  data-day={iso}
                  tabIndex={iso === focused ? 0 : -1}
                  aria-selected={selected}
                  aria-current={isToday ? "date" : undefined}
                  aria-label={`${MONTHS[parts(iso)[1] - 1]} ${day}, ${parts(iso)[0]}${isToday ? ", today" : ""}`}
                  onClick={() => onSelect(iso)}
                  onFocus={() => iso !== focused && setFocused(iso)}
                  className={cn(
                    "relative mx-auto grid size-8 place-items-center rounded-sm text-xs tnum outline-none transition-colors duration-100",
                    "focus-visible:ring-1 focus-visible:ring-muted-foreground focus-visible:ring-offset-0",
                    selected
                      ? "bg-foreground font-semibold text-background"
                      : cn("hover:bg-muted", inMonth ? "text-foreground" : "text-subtle/70", "focus-visible:bg-muted"),
                  )}
                >
                  {day}
                  {isToday && <span aria-hidden className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-ember" />}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center gap-1.5 border-t border-border pt-2.5">
        {quick("Today", today)}
        {quick("Tomorrow", addDays(today, 1))}
        {quick("Next week", nextMonday(today))}
        {onClear && value && (
          <button type="button" className="ml-auto h-6 rounded-xs px-1.5 text-2xs text-subtle hover:bg-muted hover:text-foreground" onClick={onClear}>
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

/** A button showing the date (or `placeholder`) that opens the calendar. Picking a day or Clear closes it. */
export function DatePicker({
  value,
  onChange,
  placeholder = "No date",
  disabled,
  className,
  label,
  align = "start",
}: {
  value: string | undefined;
  onChange: (iso: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Accessible name, e.g. "Due date". */
  label: string;
  align?: "start" | "center" | "end";
}) {
  const [open, setOpen] = React.useState(false);
  const pick = (iso: string | undefined) => {
    setOpen(false);
    if (iso !== value) onChange(iso);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        aria-label={`${label}: ${value ? dateLabel(value) : placeholder}`}
        className={cn(
          "inline-flex h-7 items-center gap-2 rounded-sm px-2 font-mono text-xs hover:bg-muted data-[state=open]:bg-muted disabled:pointer-events-none",
          value ? "text-foreground" : "text-subtle",
          className,
        )}
      >
        <CalendarDays className="size-3.5 flex-none text-subtle" strokeWidth={1.75} />
        {value ? dateLabel(value) : placeholder}
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto" onOpenAutoFocus={focusCalendarDay}>
        <Calendar value={value} onSelect={pick} onClear={() => pick(undefined)} />
      </PopoverContent>
    </Popover>
  );
}
