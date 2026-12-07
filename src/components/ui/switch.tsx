import { cn } from "@/lib/utils";

// On/off switch (design/project-settings.html): ember when on, grey when off. 150 ms ease-out per DESIGN.md.
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  /** Accessible name. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[18px] w-8 flex-none rounded-full transition-colors duration-150 ease-out disabled:opacity-50",
        checked ? "bg-ember" : "bg-border-strong",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 size-3.5 rounded-full transition-[transform,background-color] duration-150 ease-out",
          checked ? "translate-x-3.5 bg-white" : "bg-muted-foreground",
        )}
      />
    </button>
  );
}
