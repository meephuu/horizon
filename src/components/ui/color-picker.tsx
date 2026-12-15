import * as React from "react";
import { cn } from "@/lib/utils";
import { hexToHsv, hsvToHex, parseHex, type Hsv } from "@/lib/color";
import { Button } from "./button";

// Horizon's own colour picker (the native one doesn't follow DESIGN.md): a saturation / brightness square,
// a hue bar and a hex field, on the same flat card as the other popovers. Drag or click the square and the bar;
// arrow keys move the handles (Shift for bigger steps). Colours are `#RRGGBB`, upper case.

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Pointer dragging on an area: reports the pointer's place in it as 0–1 on both axes. */
function useAreaDrag(onMove: (x: number, y: number) => void) {
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onMove(clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height));
  };
  return {
    onPointerDown(e: React.PointerEvent<HTMLElement>) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus();
      move(e);
    },
    onPointerMove(e: React.PointerEvent<HTMLElement>) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
    },
  };
}

const HUES = "linear-gradient(to right, #f00 0%, #ff0 16.7%, #0f0 33.3%, #0ff 50%, #00f 66.7%, #f0f 83.3%, #f00 100%)";
const handle =
  "pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.45),0_1px_3px_rgba(0,0,0,.5)]";
const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card";

/** The picker body. `value` is where it starts; every change goes to `onChange`; Enter or Done calls `onDone`. */
export function ColorPicker({ value, onChange, onDone }: { value: string; onChange: (hex: string) => void; onDone: () => void }) {
  // HSV is the source of truth, so the hue survives greys (and black) instead of jumping back to red.
  const [hsv, setHsv] = React.useState<Hsv>(() => hexToHsv(value));
  const [text, setText] = React.useState(value.slice(1));
  const hex = hsvToHex(hsv);

  const set = (next: Hsv) => {
    setHsv(next);
    const h = hsvToHex(next);
    setText(h.slice(1));
    onChange(h);
  };

  const square = useAreaDrag((x, y) => set({ ...hsv, s: x, v: 1 - y }));
  const hueBar = useAreaDrag((x) => set({ ...hsv, h: x * 360 }));

  const squareKeys = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!d) return;
    e.preventDefault();
    set({ ...hsv, s: clamp01(hsv.s + d[0]), v: clamp01(hsv.v + d[1]) });
  };
  const hueKeys = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    const next =
      e.key === "ArrowLeft" || e.key === "ArrowDown"
        ? hsv.h - step
        : e.key === "ArrowRight" || e.key === "ArrowUp"
          ? hsv.h + step
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? 360
              : null;
    if (next === null) return;
    e.preventDefault();
    set({ ...hsv, h: Math.min(360, Math.max(0, next)) });
  };

  const typed = (t: string) => {
    setText(t.replace(/^#/, "").slice(0, 7));
    const parsed = parseHex(t);
    if (parsed) {
      setHsv(hexToHsv(parsed, hsv.h));
      onChange(parsed);
    }
  };

  return (
    <div className="w-[216px]">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={`Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
        {...square}
        onKeyDown={squareKeys}
        className={cn("relative h-[136px] w-full cursor-crosshair touch-none rounded-sm", focusRing)}
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
      >
        <span className={handle} style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
      </div>

      <div
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        {...hueBar}
        onKeyDown={hueKeys}
        className={cn("relative mt-3 h-3 w-full cursor-pointer touch-none rounded-full", focusRing)}
        style={{ background: HUES }}
      >
        <span className={handle} style={{ left: `${(hsv.h / 360) * 100}%`, top: "50%", background: `hsl(${hsv.h} 100% 50%)` }} />
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className="size-6 flex-none rounded-full border border-border-strong" style={{ background: hex }} aria-hidden />
        <label className="flex h-7 min-w-0 flex-1 items-center rounded-sm border border-border bg-background px-2 font-mono text-xs text-foreground transition-colors focus-within:border-border-strong">
          <span className="text-subtle" aria-hidden>
            #
          </span>
          <input
            aria-label="Hex colour"
            value={text}
            spellCheck={false}
            maxLength={7}
            onChange={(e) => typed(e.target.value)}
            onBlur={() => setText(hex.slice(1))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onDone();
              }
            }}
            className="w-full min-w-0 bg-transparent pl-0.5 uppercase outline-none"
          />
        </label>
        <Button size="sm" onClick={onDone}>
          Done
        </Button>
      </div>
      {hsv.v < 0.3 && <p className="mt-2 text-2xs text-subtle">Very dark colours are hard to see on Horizon's dark background.</p>}
    </div>
  );
}
