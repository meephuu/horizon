import type { ReactNode } from "react";

// 48px sticky bar at the top of the main column: breadcrumb left, page actions right.
export function PageBar({ crumbs, actions }: { crumbs: ReactNode; actions?: ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex h-12 flex-none items-center justify-between border-b border-border bg-background/95 px-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">{crumbs}</div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
