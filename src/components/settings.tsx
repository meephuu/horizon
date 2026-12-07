// Building blocks shared by the global Settings page and the project Settings tab (design/project-settings.html):
// cards with rows, a text field that saves on its own, segmented buttons, and a left menu that follows the scroll.
// The page sets `--settings-top` (how far below the top of the scroll area the menu sticks and sections land).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SettingsSection {
  id: string;
  label: string;
  icon: LucideIcon;
}

export const sectionId = (id: string) => `settings-${id}`;

export type SavedNote = { text: string; error: boolean } | null;

/** The short "Saved" note under the menu: `flash("Saved to …")`, or `flash(message, true)` for an error. */
export function useSavedNote() {
  const [saved, setSaved] = useState<SavedNote>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = (text: string, error = false) => {
    setSaved({ text, error });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaved(null), error ? 4000 : 1600);
  };
  return { saved, flash };
}

/** The two columns: menu on the left, cards on the right. `top`: px from the top of the scroll area (see above). */
export function SettingsLayout({ top, menu, children }: { top: number; menu: ReactNode; children: ReactNode }) {
  return (
    <div className="max-w-[1640px] px-6 pt-4 pb-[35vh]" style={{ "--settings-top": `${top}px` } as CSSProperties}>
      <div className="grid grid-cols-1 gap-6 min-[1000px]:grid-cols-[200px_minmax(0,820px)]">
        {menu}
        <div className="space-y-3">{children}</div>
      </div>
    </div>
  );
}

export function Card({
  id,
  title,
  hint,
  danger,
  children,
}: {
  id: string;
  title: string;
  hint?: ReactNode;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={sectionId(id)}
      aria-labelledby={`${sectionId(id)}-title`}
      className={cn("scroll-mt-(--settings-top) p-4", danger ? "rounded-xl border border-crimson/55 bg-card" : "card")}
    >
      <h2 id={`${sectionId(id)}-title`} className="text-sm font-semibold">
        {title}
      </h2>
      {hint && <p className="mt-0.5 text-2xs text-subtle">{hint}</p>}
      <div className="mt-3 [&>*:first-child]:border-t-0 [&>*:first-child]:pt-1">{children}</div>
    </section>
  );
}

export function Row({ title, hint, top, children }: { title: string; hint?: ReactNode; top?: boolean; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-4 border-t border-border py-3.5">
      <div>
        <p className="text-sm font-medium">{title}</p>
        {hint && <p className="mt-0.5 text-2xs text-subtle">{hint}</p>}
      </div>
      <div className={cn("min-w-0", top ? "self-start" : "self-center")}>{children}</div>
    </div>
  );
}

/** A text field that saves when you leave it or press Enter. Esc puts the saved text back. */
export function TextSetting({
  value,
  onSave,
  label,
  placeholder,
  required,
  disabled,
}: {
  value: string;
  onSave: (text: string) => void;
  label: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  // Follow the file (a reload, a change from elsewhere) unless you're typing.
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  const commit = () => {
    editing.current = false;
    const text = draft.trim();
    if (required && !text) {
      setDraft(value);
      return;
    }
    if (text !== value) onSave(text);
    setDraft(text);
  };
  return (
    <input
      aria-label={label}
      value={draft}
      placeholder={placeholder}
      disabled={disabled}
      onFocus={() => (editing.current = true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(value);
          editing.current = false;
          // Blur without saving: the draft is the saved value again.
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      className="h-8 w-full max-w-[360px] rounded-sm border border-border bg-background px-2.5 text-sm text-foreground transition-colors outline-none placeholder:text-subtle focus:border-border-strong disabled:opacity-50"
    />
  );
}

/** Segmented radio buttons (Type, Status, Where Claude opens). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  icons,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  icons?: Partial<Record<T, LucideIcon>>;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex w-fit rounded-sm border border-border p-0.5 text-xs">
      {options.map((o) => {
        const Icon: LucideIcon | undefined = icons?.[o.value];
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => !on && onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xs px-2.5 py-1 transition-colors disabled:opacity-50",
              on ? "bg-muted text-foreground" : "text-muted-foreground enabled:hover:text-foreground",
            )}
          >
            {Icon && <Icon className="size-3.5" strokeWidth={1.75} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The menu marks the last section whose top has passed the upper third of the view (the bottom: the last one).
 * A clicked item stays marked until you scroll yourself: near the end of the page a section can't reach the top,
 * so the scroll position alone would mark the one after it.
 */
export function SettingsMenu({ sections, saved }: { sections: SettingsSection[]; saved: SavedNote }) {
  const ref = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState(sections[0].id);
  const clicked = useRef(false);

  useEffect(() => {
    const main = ref.current?.closest("main");
    if (!main) return;
    const mark = () => {
      if (clicked.current) return;
      const line = main.getBoundingClientRect().top + main.clientHeight * 0.35;
      let i = 0;
      sections.forEach((s, k) => {
        const el = document.getElementById(sectionId(s.id));
        if (el && el.getBoundingClientRect().top <= line) i = k;
      });
      if (main.scrollTop + main.clientHeight >= main.scrollHeight - 4) i = sections.length - 1;
      setCurrent(sections[i].id);
    };
    // Scrolling by wheel, keys or the scrollbar hands the menu back to the scroll position.
    const release = () => (clicked.current = false);
    mark();
    main.addEventListener("scroll", mark, { passive: true });
    main.addEventListener("wheel", release, { passive: true });
    main.addEventListener("pointerdown", release);
    window.addEventListener("keydown", release);
    return () => {
      main.removeEventListener("scroll", mark);
      main.removeEventListener("wheel", release);
      main.removeEventListener("pointerdown", release);
      window.removeEventListener("keydown", release);
    };
  }, [sections]);

  return (
    <nav ref={ref} aria-label="Settings sections" className="min-[1000px]:sticky min-[1000px]:top-(--settings-top) min-[1000px]:self-start">
      <ul className="space-y-px text-sm">
        {sections.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={current === id}
              onClick={() => {
                setCurrent(id);
                clicked.current = true;
                document.getElementById(sectionId(id))?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors",
                current === id ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" strokeWidth={1.75} />
              {label}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-center gap-1.5 px-2.5 text-2xs text-subtle">
        <Check className="size-3" strokeWidth={1.75} />
        Changes save on their own
      </p>
      <p
        role="status"
        className={cn(
          "mt-1 min-h-4 px-2.5 text-2xs transition-opacity duration-150 ease-out",
          saved ? "opacity-100" : "opacity-0",
          saved?.error ? "text-ember" : "font-mono text-muted-foreground",
        )}
      >
        {saved?.text}
      </p>
    </nav>
  );
}
