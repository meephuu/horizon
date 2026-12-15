import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { COLOR_HEX, PROJECT_COLORS, colorHex, isPresetColor, type HexColor, type ProjectColor } from "@/lib/projects/model";
import { ColorPicker } from "@/components/ui/color-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";

// The project colour row (Add Project modal, project Settings): the five named colours, then a sixth swatch that
// opens Horizon's own colour picker. Before a custom colour is picked it is a small rainbow ring; after, it shows
// that colour (and stays there when a named colour is picked, so the custom one can be picked back).
// Outside click or Done keeps the picked colour; Escape puts the old one back.

const RAINBOW = "conic-gradient(#ff5e5e, #ffd35e, #6bd86b, #5ecfff, #6b6bff, #d65eff, #ff5e5e)";
const RING_MASK = "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px))";

interface Props {
  value: ProjectColor;
  onChange: (c: ProjectColor) => void;
  disabled?: boolean;
  /** sm: the modal's ringed buttons; md: the Settings dots. */
  size?: "sm" | "md";
  labelledBy?: string;
  className?: string;
}

/** A picked hex that matches a named colour is saved as that name. */
function normalise(hex: string): ProjectColor {
  return PROJECT_COLORS.find((c) => COLOR_HEX[c].toUpperCase() === hex.toUpperCase()) ?? (hex.toUpperCase() as HexColor);
}

export function ColorChoice({ value, onChange, disabled, size = "sm", labelledBy, className }: Props) {
  const [custom, setCustom] = useState<HexColor | undefined>(isPresetColor(value) ? undefined : value);
  useEffect(() => {
    if (!isPresetColor(value)) setCustom(value);
  }, [value]);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string>(colorHex(value));
  const keep = useRef(true);

  const close = (save: boolean) => {
    setOpen(false);
    if (!save) return;
    const next = normalise(draft);
    if (!isPresetColor(next)) setCustom(next);
    if (next !== value) onChange(next);
  };

  const openChange = (o: boolean) => {
    if (o) {
      setDraft(custom ?? colorHex(value));
      keep.current = true;
      setOpen(true);
    } else close(keep.current);
  };

  const customOn = !isPresetColor(value);
  // While the picker is open the sixth swatch shows the colour being picked.
  const shown = open ? draft : custom;

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : "Colour"} className={cn("flex items-center", size === "sm" ? "h-8 gap-1" : "gap-2.5", className)}>
      {PROJECT_COLORS.map((c) => (
        <Swatch key={c} size={size} on={value === c} fill={COLOR_HEX[c]} label={c} disabled={disabled} onClick={() => value !== c && onChange(c)} />
      ))}
      <Popover open={open} onOpenChange={openChange}>
        <PopoverTrigger asChild>
          <Swatch
            size={size}
            on={customOn}
            fill={shown}
            label={custom ? `Custom colour ${custom}` : "Custom colour"}
            disabled={disabled}
            aria-haspopup="dialog"
          />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-auto"
          aria-label="Custom colour"
          onEscapeKeyDown={() => (keep.current = false)}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("[role=slider]")?.focus();
          }}
        >
          <ColorPicker value={draft} onChange={setDraft} onDone={() => close(true)} />
        </PopoverContent>
      </Popover>
    </div>
  );
}

interface SwatchProps extends React.ComponentProps<"button"> {
  size: "sm" | "md";
  on: boolean;
  /** The colour, or undefined for the rainbow ring. */
  fill: string | undefined;
  label: string;
}

function Swatch({ size, on, fill, label, className, ...props }: SwatchProps) {
  const dot = fill ? { background: fill } : { background: RAINBOW, mask: RING_MASK, WebkitMask: RING_MASK };
  if (size === "md") {
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        aria-label={label}
        title={label}
        className={cn(
          "grid size-[22px] place-items-center rounded-full outline-offset-2 transition-[outline-color] disabled:opacity-50",
          on ? "outline-2 outline-foreground" : "outline-2 outline-transparent hover:outline-border-strong",
          className,
        )}
        {...props}
      >
        <span className="size-full rounded-full" style={dot} />
      </button>
    );
  }
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-7 place-items-center rounded-full border transition-colors disabled:opacity-50",
        on ? "border-foreground/70" : "border-transparent hover:border-border-strong",
        className,
      )}
      {...props}
    >
      <span className="size-4 rounded-full" style={dot} />
    </button>
  );
}
