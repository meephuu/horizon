import { useMemo, type ComponentType, type ReactNode } from "react";
import { ContextMenu } from "radix-ui";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  FolderMinus,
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
import { useProjects } from "@/store/projects";
import { problemText, type Project } from "@/lib/projects/model";
import { openTaskCount } from "@/lib/projects/summary";
import { liveSessionRow } from "@/lib/projects/timeline";
import { CLAUDE_APP_MENU_LABEL } from "@/lib/projects/model";
import { useNow } from "@/hooks/useNow";
import { useActivity } from "@/store/activity";
import { useClaudeApp } from "@/store/claude";
import { ProjectFolderIcon } from "@/components/project-icons";
import { useSearch } from "@/components/SearchDialog";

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

const menuItem =
  "flex cursor-default items-center gap-2 rounded-xs px-2 py-1.5 text-sm text-foreground outline-none data-[highlighted]:bg-muted data-[disabled]:pointer-events-none data-[disabled]:opacity-50";

/** One project. Drag it to move it; its menu and Alt+↑ / Alt+↓ do the same (`move`: -1 up, 1 down). */
function ProjectLink({ project, index, count, move }: { project: Project; index: number; count: number; move: (by: -1 | 1) => void }) {
  const sortable = useSortable({ id: project.path });
  const logs = useActivity((s) => s.logs[project.path]);
  const now = useNow().getTime();
  // A Claude session is live in this project (docs/SPEC.md → 5): a small pulsing dot beside the name.
  const live = useMemo(() => liveSessionRow(logs ?? [], now) !== null, [logs, now]);
  const active = useNav((s) => s.page === "project" && s.projectPath === project.path);
  const openProject = useNav((s) => s.openProject);
  const remove = useProjects((s) => s.remove);
  const paused = project.meta.status === "paused";
  const done = project.meta.status === "done";

  let trailing: ReactNode = null;
  if (project.problem) {
    trailing = <AlertTriangle className="size-3.5 flex-none text-ember" strokeWidth={1.75} aria-label="Needs attention" />;
  } else if (paused) {
    trailing = <span className="text-2xs">Paused</span>;
  } else if (done) {
    trailing = <span className="text-2xs">Done</span>;
  } else {
    const open = openTaskCount(project.roadmap);
    if (open) trailing = <span className="tnum text-2xs text-subtle">{open}</span>;
  }

  return (
    <li
      ref={sortable.setNodeRef}
      style={{ transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }}
      className={cn(sortable.isDragging && "relative z-10 rounded-sm bg-card")}
    >
      <ContextMenu.Root>
        <ContextMenu.Trigger asChild>
          <button
            className={cn(navItem, (paused || done) && "text-subtle", active && navItemActive)}
            aria-current={active ? "page" : undefined}
            title={project.problem ? problemText(project.problem) : index < 9 ? `${project.path}  (Ctrl+${index + 1})` : project.path}
            onClick={() => openProject(project.path)}
            {...sortable.listeners}
            onKeyDown={(e) => {
              if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
              e.preventDefault();
              move(e.key === "ArrowUp" ? -1 : 1);
            }}
          >
            <ProjectFolderIcon color={project.meta.color} muted={paused || done} />
            <span className="flex-1 truncate">{project.meta.name}</span>
            {live && <span className="live" aria-label="Claude session live" />}
            {trailing}
          </button>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content className="z-50 min-w-[200px] rounded-md border border-border-strong bg-card p-1 shadow-xl">
            <ContextMenu.Item className={menuItem} disabled={index === 0} onSelect={() => move(-1)}>
              <ArrowUp className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
              <span className="flex-1">Move up</span>
              <span className="kbd">Alt ↑</span>
            </ContextMenu.Item>
            <ContextMenu.Item className={menuItem} disabled={index === count - 1} onSelect={() => move(1)}>
              <ArrowDown className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
              <span className="flex-1">Move down</span>
              <span className="kbd">Alt ↓</span>
            </ContextMenu.Item>
            <ContextMenu.Separator className="my-1 h-px bg-border" />
            <ContextMenu.Item
              className={menuItem}
              onSelect={() => remove(project.path)}
            >
              <FolderMinus className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
              Remove from Horizon
            </ContextMenu.Item>
            <p className="px-2 pt-0.5 pb-1 text-2xs text-subtle">The folder and its files stay where they are.</p>
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    </li>
  );
}

/**
 * The box at the bottom (decided 2026-12-15): while a Claude session is live, which project it's in (click opens it);
 * otherwise where Claude opens (click opens Settings).
 */
function ClaudeStatus({ projects }: { projects: Project[] }) {
  const logs = useActivity((s) => s.logs);
  const app = useClaudeApp();
  const now = useNow().getTime();
  const openProject = useNav((s) => s.openProject);
  const go = useNav((s) => s.go);
  const live = useMemo(() => projects.filter((p) => liveSessionRow(logs[p.path] ?? [], now)), [projects, logs, now]);
  const first = live[0];

  return (
    <button
      type="button"
      className="w-full rounded-md border border-border bg-card p-3 text-left transition-colors duration-150 ease-out hover:bg-muted"
      onClick={() => (first ? openProject(first.path) : go("settings"))}
      title={first ? `Open ${first.meta.name}` : "Change where Claude opens in Settings"}
    >
      <div className="flex items-center gap-2">
        <span className="grid size-7 flex-none place-items-center rounded-sm border border-border-strong bg-muted">
          <Terminal className="size-3.5 text-foreground" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            {first ? "Claude is working" : "Claude Code"}
            {first && <span className="live" aria-label="Session live" />}
          </p>
          <p className="truncate text-2xs text-subtle">
            {first ? (
              <>
                in <span className="text-muted-foreground">{first.meta.name}</span>
                {live.length > 1 && ` and ${live.length - 1} more`}
              </>
            ) : (
              `Opens in ${CLAUDE_APP_MENU_LABEL[app]}`
            )}
          </p>
        </div>
      </div>
    </button>
  );
}

export function Sidebar() {
  const projects = useProjects((s) => s.projects);
  const status = useProjects((s) => s.status);
  const addFromPicker = useProjects((s) => s.addFromPicker);
  const listed = projects.filter((p) => p.meta.status !== "archived");
  const openTotal = projects.reduce((n, p) => n + (p.meta.status === "active" ? openTaskCount(p.roadmap) : 0), 0);
  const canAdd = status === "ready";
  const reorder = useProjects((s) => s.reorder);
  // A few pixels before a drag starts, so a click still opens the project.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const paths = listed.map((p) => p.path);
  const moveTo = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= paths.length || from === to) return;
    void reorder(arrayMove(paths, from, to));
  };

  return (
    <aside className="flex w-[220px] flex-none flex-col gap-3 border-r border-border p-3">
      <nav className="space-y-px">
        <button className={navItem} onClick={() => useSearch.getState().setOpen(true)}>
          <Search className="size-4" strokeWidth={1.75} />
          <span className="flex-1">Search</span>
          <span className="kbd">Ctrl K</span>
        </button>
        <NavLink page="dashboard" icon={LayoutGrid}>
          Dashboard
        </NavLink>
        <NavLink
          page="my-tasks"
          icon={ListChecks}
          trailing={openTotal > 0 && <span className="tnum text-2xs text-subtle">{openTotal}</span>}
        >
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
            className="grid size-5 place-items-center rounded-xs text-subtle hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            aria-label="Add project"
            disabled={!canAdd}
            onClick={addFromPicker}
          >
            <Plus className="size-3.5" strokeWidth={1.75} />
          </button>
        </div>
        {listed.length > 0 ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={({ active, over }) => over && moveTo(paths.indexOf(String(active.id)), paths.indexOf(String(over.id)))}
          >
            <SortableContext items={paths} strategy={verticalListSortingStrategy}>
              <ul className="space-y-px">
                {listed.map((p, i) => (
                  <ProjectLink key={p.path} project={p} index={i} count={listed.length} move={(by) => moveTo(i, i + by)} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        ) : (
          status === "ready" && <p className="px-2.5 py-1.5 text-xs text-subtle">No projects yet</p>
        )}
        <button
          className={cn(navItem, "mt-px text-subtle disabled:pointer-events-none disabled:opacity-50")}
          disabled={!canAdd}
          onClick={addFromPicker}
        >
          <FolderPlus className="size-4" strokeWidth={1.75} />
          Add project
        </button>
      </div>

      <div className="mt-auto space-y-2">
        <ClaudeStatus projects={listed} />
        <NavLink page="settings" icon={Settings}>
          Settings
        </NavLink>
      </div>
    </aside>
  );
}
