import type { ReactNode } from "react";

/** A Dashboard card's "nothing here yet" box: one line, and at most one action under it (decided 2026-12-15). */
export function EmptyBox({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-2 flex flex-col items-center gap-2.5 rounded-sm bg-muted px-3 py-6 text-center">
      <p className="max-w-[420px] text-xs text-subtle">{children}</p>
      {action}
    </div>
  );
}
