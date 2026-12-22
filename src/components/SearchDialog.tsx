// The Ctrl+K palette: a popup over the page that finds projects and tasks (decided 2026-12-16) and runs commands
// (v0.2). With nothing typed it lists what you can do here. Enter opens or runs the marked row.
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  Activity,
  ChartNoAxesGantt,
  CodeXml,
  Columns3,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  List,
  ListChecks,
  PanelTop,
  Plus,
  NotebookPen,
  Search,
  Settings,
  Sparkles,
  Terminal,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import * as api from "@/lib/projects/api";
import { findCommands, type Command, type CommandId } from "@/lib/projects/commands";
import { search, type TaskHit } from "@/lib/projects/search";
import type { Project } from "@/lib/projects/model";
import { focusMilestone } from "@/lib/projects/summary";
import { isReadOnly } from "@/lib/roadmap";
import { openClaude, openInEditor } from "@/store/claude";
import { useEditor } from "@/store/editor";
import { useNav } from "@/store/nav";
import { useProjects } from "@/store/projects";
import { showAddTask, showRoadmap, useRoadmapView, type ProjectView } from "@/store/roadmapView";
import { useDraftRoadmap } from "@/components/DraftRoadmapDialog";
import { ProjectFolderIcon } from "@/components/project-icons";
import { StatusDot } from "@/pages/project/parts";

export const useSearch = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

type Hit = { kind: "project"; project: Project } | { kind: "command"; command: Command } | ({ kind: "task" } & TaskHit);

const GROUP_LABEL: Record<Hit["kind"], string> = { project: "Projects", command: "Commands", task: "Tasks" };

const COMMAND_ICONS: Record<CommandId, LucideIcon> = {
  claude: Terminal,
  "new-task": Plus,
  overview: PanelTop,
  list: List,
  board: Columns3,
  timeline: ChartNoAxesGantt,
  notes: NotebookPen,
  activity: Activity,
  "project-settings": Settings,
  draft: Sparkles,
  editor: CodeXml,
  folder: FolderOpen,
  "go-dashboard": LayoutGrid,
  "go-my-tasks": ListChecks,
  "go-activity": Activity,
  "go-settings": Settings,
  "add-project": FolderPlus,
};

/** Tasks can be added: roadmap.md is readable and has a milestone. */
const canEdit = (p: Project) => p.roadmap !== null && !isReadOnly(p.roadmap) && p.roadmap.milestones.length > 0;

function runCommand({ id, project }: Command) {
  const nav = useNav.getState();
  const show = (view: Partial<ProjectView>) => {
    if (!project) return;
    useRoadmapView.getState().update(project.path, () => view);
    nav.openProject(project.path);
  };
  switch (id) {
    case "go-dashboard":
      return nav.go("dashboard");
    case "go-my-tasks":
      return nav.go("my-tasks");
    case "go-activity":
      return nav.go("activity");
    case "go-settings":
      return nav.go("settings");
    case "add-project":
      return void useProjects.getState().addFromPicker();
  }
  if (!project) return;
  switch (id) {
    case "claude":
      // Its page shows the message if Claude can't be opened.
      nav.openProject(project.path);
      return void openClaude(project.path);
    case "new-task": {
      const focus = focusMilestone(project.roadmap);
      showAddTask(project.path, focus ? project.roadmap!.milestones.indexOf(focus) : 0);
      return nav.openProject(project.path);
    }
    case "list":
      return show({ tab: "roadmap", mode: "list" });
    case "board":
      return show({ tab: "roadmap", mode: "board" });
    case "timeline":
      return show({ tab: "roadmap", mode: "timeline" });
    case "notes":
      return show({ tab: "notes" });
    case "overview":
      return show({ tab: "overview" });
    case "activity":
      return show({ tab: "activity" });
    case "project-settings":
      return show({ tab: "settings" });
    case "draft":
      return useDraftRoadmap.getState().open(project.path);
    case "editor":
      return void openInEditor(project.path);
    case "folder":
      return void api.showFolder(project.path).catch((e) => useEditor.getState().showNotice(project.path, { kind: "error", text: String(e) }));
  }
}

function openHit(hit: Hit) {
  const { openProject } = useNav.getState();
  if (hit.kind === "command") {
    runCommand(hit.command);
    return;
  }
  if (hit.kind === "project") {
    openProject(hit.project.path);
    return;
  }
  showRoadmap(hit.project.path);
  openProject(hit.project.path);
  useRoadmapView.getState().openDrawer(hit.project.path, hit.ref);
}

const hitKey = (hit: Hit) =>
  hit.kind === "project"
    ? `p-${hit.project.path}`
    : hit.kind === "command"
      ? `c-${hit.command.id}-${hit.command.project?.path ?? ""}`
      : `t-${hit.project.path}-${hit.ref.milestone}-${hit.ref.item}`;

function CommandRow({ command }: { command: Command }) {
  const Icon = COMMAND_ICONS[command.id];
  return (
    <>
      <Icon className="size-4 flex-none text-muted-foreground" strokeWidth={1.75} />
      <span className="min-w-0 flex-1 truncate">{command.label}</span>
      {command.project && <span className="max-w-[40%] flex-none truncate text-2xs text-subtle">{command.project.meta.name}</span>}
    </>
  );
}

export function SearchDialog() {
  const open = useSearch((s) => s.open);
  const setOpen = useSearch((s) => s.setOpen);
  const projects = useProjects((s) => s.projects);
  const current = useNav((s) => (s.page === "project" ? s.projectPath : null));
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  const results = search(projects, query);
  const commands = findCommands(query, { current: projects.find((p) => p.path === current), projects, canEdit });
  const hits: Hit[] = [
    ...results.projects.map((project) => ({ kind: "project" as const, project })),
    ...commands.map((command) => ({ kind: "command" as const, command })),
    ...results.tasks.map((t) => ({ kind: "task" as const, ...t })),
  ];
  const marked = Math.min(active, Math.max(hits.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${marked}"]`)?.scrollIntoView({ block: "nearest" });
  }, [marked]);

  const choose = (hit: Hit | undefined) => {
    if (!hit) return;
    setOpen(false);
    openHit(hit);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed top-[14vh] left-1/2 z-50 w-[min(560px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-xl border border-border-strong bg-card shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <DialogPrimitive.Title className="sr-only">Search and commands</DialogPrimitive.Title>
          <div className="flex items-center gap-2.5 border-b border-border px-4">
            <Search className="size-4 flex-none text-subtle" strokeWidth={1.75} />
            <input
              autoFocus
              value={query}
              placeholder="Search projects and tasks, or run a command"
              aria-label="Search projects and tasks, or run a command"
              aria-controls="search-results"
              aria-activedescendant={hits.length ? `search-hit-${marked}` : undefined}
              className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && hits.length) {
                  e.preventDefault();
                  setActive((marked + 1) % hits.length);
                } else if (e.key === "ArrowUp" && hits.length) {
                  e.preventDefault();
                  setActive((marked - 1 + hits.length) % hits.length);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  choose(hits[marked]);
                }
              }}
            />
            <span className="kbd">Esc</span>
          </div>

          {hits.length ? (
              <ul id="search-results" ref={listRef} role="listbox" aria-label="Results" className="max-h-[360px] overflow-y-auto p-1.5">
                {hits.map((hit, i) => {
                  const first = i === 0 || hits[i - 1].kind !== hit.kind;
                  return (
                    <li key={hitKey(hit)} role="presentation">
                      {first && <p className="px-2.5 pt-1.5 pb-1 text-2xs text-subtle">{GROUP_LABEL[hit.kind]}</p>}
                      <div
                        id={`search-hit-${i}`}
                        data-index={i}
                        role="option"
                        aria-selected={i === marked}
                        className={cn("flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2", i === marked && "bg-muted")}
                        onMouseMove={() => i !== marked && setActive(i)}
                        onClick={() => choose(hit)}
                      >
                        {hit.kind === "project" ? (
                          <>
                            <ProjectFolderIcon color={hit.project.meta.color} />
                            <span className="flex-1 truncate">{hit.project.meta.name}</span>
                          </>
                        ) : hit.kind === "command" ? (
                          <CommandRow command={hit.command} />
                        ) : (
                          <>
                            <StatusDot status={hit.task.status} />
                            <span
                              className={cn(
                                "min-w-0 flex-1 truncate",
                                (hit.task.status === "done" || hit.task.status === "cancelled") && "text-muted-foreground line-through decoration-subtle",
                              )}
                            >
                              {hit.task.title}
                            </span>
                            <span className="max-w-[40%] flex-none truncate text-2xs text-subtle">
                              {hit.project.meta.name} · {hit.milestone.title}
                            </span>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-4 py-6 text-center text-xs text-subtle">Nothing matches "{query.trim()}".</p>
            )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
