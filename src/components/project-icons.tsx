import { Folder } from "lucide-react";
import { cn } from "@/lib/utils";
import { COLOR_FILL, COLOR_HEX, type ProjectColor } from "@/lib/projects/model";

/** Small folder icon in the project colour (sidebar, focus card). Paused projects are grey. */
export function ProjectFolderIcon({ color, muted, className }: { color: ProjectColor; muted?: boolean; className?: string }) {
  return (
    <Folder
      className={cn("size-4 flex-none", className)}
      strokeWidth={1.75}
      style={muted ? undefined : { color: COLOR_HEX[color], fill: COLOR_FILL[color] }}
      aria-hidden
    />
  );
}

/** The folder illustration on project cards, with a small stripe in the project colour. */
export function ProjectFolderArt({ color, className }: { color: ProjectColor; className?: string }) {
  return (
    <svg viewBox="0 0 88 60" className={cn("h-[52px] w-[76px] flex-none", className)} aria-hidden>
      <path
        d="M6 4.5h22.5c1.6 0 3 .8 3.9 2.1l3 4.4H82c1.9 0 3.5 1.6 3.5 3.5V54c0 1.9-1.6 3.5-3.5 3.5H6c-1.9 0-3.5-1.6-3.5-3.5V8c0-1.9 1.6-3.5 3.5-3.5Z"
        fill="#19171B"
        stroke="#322D34"
      />
      <path
        d="M2.5 18.5c0-1.9 1.6-3.5 3.5-3.5h76c1.9 0 3.5 1.6 3.5 3.5V54c0 1.9-1.6 3.5-3.5 3.5H6c-1.9 0-3.5-1.6-3.5-3.5Z"
        fill="#1E1B20"
        stroke="#3A343C"
      />
      <rect x="62.5" y="52.5" width="16" height="2.3" rx="1.15" fill={COLOR_HEX[color]} />
    </svg>
  );
}
