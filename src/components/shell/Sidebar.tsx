import type { ComponentType, ReactNode } from "react";
import {
  Activity,
  FolderPlus,
  LayoutGrid,
  ListChecks,
  Plus,
  Search,
  Settings,
  Terminal,
  type LucideProps,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useNav, type Page } from "@/store/nav";
import logo from "@/assets/horizon-logo-glow.svg";

const navItem =
  "flex w-full items-center gap-2.5 rounded-sm border border-transparent px-2.5 py-1.5 text-left text-muted-foreground transition-colors duration-150 ease-out hover:bg-muted hover:text-foreground";
const navItemActive = "border-border bg-muted font-medium text-foreground";

function NavLink({
  page,
  icon: Icon,
  children,
  trailing,
}: {
  page: Page;
  icon: ComponentType<LucideProps>;
  children: ReactNode;
  trailing?: ReactNode;
}) {
  const current = useNav((s) => s.page);
  const go = useNav((s) => s.go);
  const active = current === page;
  return (
    <button
      className={cn(navItem, active && navItemActive)}
      aria-current={active ? "page" : undefined}
      onClick={() => go(page)}
    >
      <Icon className={cn("size-4", active && "text-muted-foreground")} strokeWidth={1.75} />
      <span className="flex-1">{children}</span>
      {trailing}
    </button>
  );
}

export function Sidebar() {
  return (
    <aside className="flex w-[220px] flex-none flex-col gap-3 border-r border-border p-3">
      <button className="flex items-center gap-2.5 rounded-md border border-border bg-card px-2.5 py-2 text-left transition-colors duration-150 ease-out hover:bg-muted">
        <img src={logo} alt="" className="h-[22px] w-[40px] flex-none object-cover" />
        <span className="flex-1 text-sm font-semibold">Horizon</span>
        <span className="font-mono text-2xs text-subtle">v0.1</span>
      </button>

      <nav className="space-y-px">
        <button className={navItem}>
          <Search className="size-4" strokeWidth={1.75} />
          <span className="flex-1">Search</span>
          <span className="kbd">Ctrl K</span>
        </button>
        <NavLink page="dashboard" icon={LayoutGrid}>
          Dashboard
        </NavLink>
        <NavLink page="my-tasks" icon={ListChecks}>
          My tasks
        </NavLink>
        <NavLink page="activity" icon={Activity}>
          Activity
        </NavLink>
      </nav>

      <div className="border-t border-border pt-3">
        <div className="flex items-center justify-between px-2.5 pb-1">
          <span className="text-2xs font-medium text-subtle">Projects</span>
          <button
            className="grid size-5 place-items-center rounded-xs text-subtle hover:bg-muted hover:text-foreground"
            aria-label="Add project"
          >
            <Plus className="size-3.5" strokeWidth={1.75} />
          </button>
        </div>
        {/* Project list is filled from config.json in Step 2 Part B. */}
        <p className="px-2.5 py-1.5 text-xs text-subtle">No projects yet</p>
        <button className={cn(navItem, "text-subtle")}>
          <FolderPlus className="size-4" strokeWidth={1.75} />
          Add project
        </button>
      </div>

      <div className="mt-auto space-y-2">
        <div className="rounded-md border border-border bg-card p-3">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-sm border border-border-strong bg-muted">
              <Terminal className="size-3.5 text-foreground" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium">Claude Code</p>
              <p className="text-2xs text-subtle">Not connected yet</p>
            </div>
          </div>
        </div>
        <NavLink page="settings" icon={Settings}>
          Settings
        </NavLink>
      </div>
    </aside>
  );
}
