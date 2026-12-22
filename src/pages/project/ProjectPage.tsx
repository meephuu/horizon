import { useState } from "react";
import { AlertTriangle, ChevronDown, CodeXml, RefreshCw, Terminal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDraftRoadmap } from "@/components/DraftRoadmapDialog";
import { ProjectFolderArt } from "@/components/project-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { CLAUDE_APPS, CLAUDE_APP_MENU_LABEL, TYPE_LABEL, problemText, type ClaudeApp, type Project } from "@/lib/projects/model";
import { openTaskCount } from "@/lib/projects/summary";
import { openClaude, openInEditor, setClaudeApp, setClaudeHooks, setClaudeRules, useClaudeApp } from "@/store/claude";
import { useEditor } from "@/store/editor";
import { useProjectView, useRoadmapView, type ProjectTab } from "@/store/roadmapView";
import { ActivityTab } from "./ActivityTab";
import { NotesTab } from "./NotesTab";
import { OverviewTab } from "./OverviewTab";
import { RoadmapTab } from "./RoadmapTab";
import { SettingsTab } from "./SettingsTab";
import { TaskDrawer } from "./TaskDrawer";

export const TAB_LABEL: Record<ProjectTab, string> = {
  overview: "Overview",
  roadmap: "Roadmap",
  notes: "Notes",
  activity: "Activity",
  settings: "Settings",
};

const STATUS_PILL: Record<Project["meta"]["status"], string | null> = { active: null, paused: "Paused", done: "Done", archived: "Archived" };

/** "Start Claude" with a menu: where Claude opens (app-wide), and the CLAUDE.md rule and session log switches (this project). */
function StartClaude({ project, canOpen }: { project: Project; canOpen: boolean }) {
  const app = useClaudeApp();
  const [busy, setBusy] = useState(false);
  // The rule switch writes project.json, so it needs a readable one.
  const canSetRules = project.problem === null || project.problem.kind === "missing-roadmap" || project.problem.kind === "roadmap-error";
  const opensIn = CLAUDE_APP_MENU_LABEL[app];
  return (
    <div className="flex">
      <Button
        variant="sunset"
        className="rounded-r-none"
        disabled={!canOpen}
        title={`Open Claude Code for this project in ${opensIn}`}
        onClick={() => openClaude(project.path)}
      >
        <Terminal className="size-4" strokeWidth={1.75} />
        Start Claude
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="sunset" size="icon" className="w-7 rounded-l-none border-l border-white/25" aria-label="Claude options">
            <ChevronDown strokeWidth={2} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Open Claude in (all projects)</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={app} onValueChange={(v) => setClaudeApp(v as ClaudeApp).catch(() => {})}>
            {CLAUDE_APPS.map((a) => (
              <DropdownMenuRadioItem key={a} value={a}>
                {CLAUDE_APP_MENU_LABEL[a]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>This project</DropdownMenuLabel>
          {project.roadmap && (
            <DropdownMenuItem disabled={!canOpen} onSelect={() => useDraftRoadmap.getState().open(project.path)}>
              Draft a roadmap…
            </DropdownMenuItem>
          )}
          <DropdownMenuCheckboxItem
            checked={project.meta.claude.rule}
            disabled={busy || !canOpen || !canSetRules}
            onCheckedChange={async (on) => {
              setBusy(true);
              await setClaudeRules(project.path, on === true);
              setBusy(false);
            }}
          >
            Keep Claude rules in CLAUDE.md
          </DropdownMenuCheckboxItem>
          <p className="px-2 pt-0.5 pb-1.5 text-2xs leading-4 text-subtle">
            Tells Claude to tick off tasks in .horizon/roadmap.md as it works. Only Horizon's marked block is changed.
          </p>
          <DropdownMenuCheckboxItem
            checked={project.meta.claude.hooks}
            disabled={busy || !canOpen || !canSetRules}
            onCheckedChange={async (on) => {
              setBusy(true);
              await setClaudeHooks(project.path, on === true);
              setBusy(false);
            }}
          >
            Log Claude's sessions
          </DropdownMenuCheckboxItem>
          <p className="px-2 pt-0.5 pb-1.5 text-2xs leading-4 text-subtle">
            Adds hooks to .claude/settings.local.json that note when Claude starts, edits a file and stops, in
            .horizon/log.jsonl (kept out of git).
          </p>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function Header({ project }: { project: Project }) {
  const { meta } = project;
  const pill = STATUS_PILL[meta.status];
  const canOpen = project.problem?.kind !== "missing-folder";
  return (
    <header className="max-w-[1640px] px-6 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <ProjectFolderArt color={meta.color} />
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate">{meta.name}</h1>
              {pill && <span className="flex-none rounded-full border border-border px-2 py-0.5 text-2xs text-muted-foreground">{pill}</span>}
            </div>
            {meta.description && <p className="mt-0.5 text-sm text-muted-foreground">{meta.description}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-2xs">
              <span className="rounded-xs border border-border-strong bg-muted px-1.5 py-px text-muted-foreground">{TYPE_LABEL[meta.type]}</span>
              <span className="px-1 font-mono text-subtle">{project.path}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button disabled={!canOpen} title="Open this folder in VS Code" onClick={() => openInEditor(project.path)}>
            <CodeXml strokeWidth={1.75} />
            Open in editor
          </Button>
          <StartClaude project={project} canOpen={canOpen} />
        </div>
      </div>
    </header>
  );
}

function Tabs({ project, tab, onTab }: { project: Project; tab: ProjectTab; onTab: (t: ProjectTab) => void }) {
  return (
    <nav className="sticky top-12 z-[5] mt-4 border-b border-border bg-background/95 px-6" aria-label="Project sections">
      <div className="flex gap-6 text-sm" role="tablist">
        {(Object.keys(TAB_LABEL) as ProjectTab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={cn(
              "relative py-2.5",
              tab === t
                ? "font-medium text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => onTab(t)}
          >
            {TAB_LABEL[t]}
            {t === "roadmap" && project.roadmap && (
              <span className="tnum ml-1 text-2xs font-normal text-subtle">{openTaskCount(project.roadmap)}</span>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}

function NoticeBanner({ path }: { path: string }) {
  const notice = useEditor((s) => s.notices[path]);
  const dismiss = useEditor((s) => s.dismissNotice);
  if (!notice) return null;
  const Icon = notice.kind === "reloaded" ? RefreshCw : AlertTriangle;
  return (
    <div
      role="alert"
      className={cn(
        "mx-6 mt-4 flex max-w-[1592px] items-start gap-3 rounded-sm border px-3 py-2 text-xs",
        notice.kind === "reloaded" ? "border-border-strong bg-muted" : "border-crimson/60 bg-crimson/10",
      )}
    >
      <Icon className={cn("mt-0.5 size-3.5 flex-none", notice.kind === "reloaded" ? "text-gold" : "text-ember")} strokeWidth={1.75} />
      <span className="flex-1 leading-5">{notice.text}</span>
      <button className="grid size-5 place-items-center rounded-xs text-subtle hover:bg-muted hover:text-foreground" aria-label="Dismiss" onClick={() => dismiss(path)}>
        <X className="size-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}

function ProblemCard({ project, onSettings }: { project: Project; onSettings: () => void }) {
  return (
    <div className="max-w-[1640px] px-6 pt-4">
      <section role="alert" className="card flex gap-3 p-4">
        <AlertTriangle className="mt-0.5 size-4 flex-none text-ember" strokeWidth={1.75} />
        <div className="flex-1">
          <p className="text-sm font-semibold">This project needs attention</p>
          <p className="mt-1 text-xs text-muted-foreground">{project.problem && problemText(project.problem)}</p>
        </div>
        {project.problem?.kind === "missing-folder" && (
          <Button size="sm" onClick={onSettings}>
            Relink in Settings
          </Button>
        )}
      </section>
    </div>
  );
}

export function ProjectPage({ project }: { project: Project }) {
  const { tab } = useProjectView(project.path);
  const update = useRoadmapView((s) => s.update);
  const setTab = (t: ProjectTab) => update(project.path, () => ({ tab: t }));

  let body;
  if (tab === "overview") body = <OverviewTab project={project} />;
  else if (tab === "notes") body = <NotesTab project={project} />;
  else if (tab === "activity") body = <ActivityTab project={project} />;
  else if (tab === "settings") body = <SettingsTab project={project} />;
  else if (!project.roadmap) body = <ProblemCard project={project} onSettings={() => setTab("settings")} />;
  else body = <RoadmapTab project={project} />;

  return (
    <>
      <Header project={project} />
      <Tabs project={project} tab={tab} onTab={setTab} />
      <NoticeBanner path={project.path} />
      {body}
      <TaskDrawer />
    </>
  );
}
