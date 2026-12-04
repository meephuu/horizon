import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X } from "lucide-react";

// The window has no native frame (tauri.conf.json → decorations: false),
// so this bar is the drag region and holds the Windows controls.
function win() {
  return isTauri() ? getCurrentWindow() : null;
}

const control =
  "grid h-full w-11 place-items-center text-muted-foreground transition-colors duration-150 ease-out hover:bg-muted hover:text-foreground";

export function TitleBar() {
  return (
    <header
      data-tauri-drag-region
      className="flex h-8 flex-none items-center justify-between border-b border-border select-none"
    >
      <div data-tauri-drag-region className="pl-4 text-2xs text-subtle">
        Horizon
      </div>
      <div className="flex h-full">
        <button className={control} aria-label="Minimize" onClick={() => win()?.minimize()}>
          <Minus className="size-3.5" strokeWidth={1.75} />
        </button>
        <button className={control} aria-label="Maximize" onClick={() => win()?.toggleMaximize()}>
          <Square className="size-3" strokeWidth={1.75} />
        </button>
        <button
          className={`${control} hover:bg-crimson hover:text-core`}
          aria-label="Close"
          onClick={() => win()?.close()}
        >
          <X className="size-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}
