import { useEffect, useRef } from "react";
import { Activity, ChevronRight, FolderPlus, LayoutGrid, ListChecks, Settings, X, type LucideIcon } from "lucide-react";
import { TitleBar } from "@/components/shell/TitleBar";
import { Sidebar } from "@/components/shell/Sidebar";
import { PageBar } from "@/components/shell/PageBar";
import { Button } from "@/components/ui/button";
import { AddProjectDialog } from "@/components/AddProjectDialog";
import { DraftRoadmapDialog } from "@/components/DraftRoadmapDialog";
import { SearchDialog, useSearch } from "@/components/SearchDialog";
import { Welcome } from "@/pages/welcome/Welcome";
import { ProjectFolderIcon } from "@/components/project-icons";
import { Dashboard } from "@/pages/dashboard/Dashboard";
import { ProjectPage, TAB_LABEL } from "@/pages/project/ProjectPage";
import { SettingsPage } from "@/pages/settings/SettingsPage";
import { MyTasksPage } from "@/pages/my-tasks/MyTasksPage";
import { ActivityPage } from "@/pages/activity/ActivityPage";
import { pageTitles, useNav, type Page } from "@/store/nav";
import { fixHookPaths } from "@/store/claude";
import { updateSkill } from "@/store/skill";
import { startLiveUpdates } from "@/store/live";
import { startActivity } from "@/store/activity";
import { useProjects } from "@/store/projects";
import { useRoadmapView } from "@/store/roadmapView";

const pageIcons: Record<Page, LucideIcon> = {
  dashboard: LayoutGrid,
  "my-tasks": ListChecks,
  activity: Activity,
  settings: Settings,
};

function Placeholder({ title }: { title: string }) {
  return (
    <div className="max-w-[1640px] px-6 pt-5 pb-10">
      <h1>{title}</h1>
      <section className="card mt-4 p-4">
        <p className="text-sm font-semibold">Nothing here yet</p>
        <p className="mt-1 text-muted-foreground">This page is built in a later step.</p>
      </section>
    </div>
  );
}

function ErrorBanner() {
  const error = useProjects((s) => s.actionError);
  const dismiss = useProjects((s) => s.dismissError);
  if (!error) return null;
  return (
    <div role="alert" className="mx-6 mt-4 flex items-center gap-3 rounded-sm border border-crimson/60 bg-crimson/10 px-3 py-2 text-xs">
      <span className="flex-1">{error}</span>
      <button className="grid size-5 place-items-center rounded-xs text-subtle hover:bg-muted hover:text-foreground" aria-label="Dismiss" onClick={dismiss}>
        <X className="size-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}

export default function App() {
  const page = useNav((s) => s.page);
  const projectPath = useNav((s) => s.projectPath);
  const project = useProjects((s) => s.projects.find((p) => p.path === projectPath));
  const load = useProjects((s) => s.load);
  const canAdd = useProjects((s) => s.status === "ready");
  // First launch: the Welcome page takes the Dashboard's place, without the page bar (docs/SPEC.md → 5.1).
  const noProjects = useProjects((s) => s.status === "ready" && s.projects.length === 0);
  const addFromPicker = useProjects((s) => s.addFromPicker);
  const projectTab = useRoadmapView((s) => (projectPath ? (s.views[projectPath]?.tab ?? "overview") : null));

  useEffect(() => {
    // Once loaded, make sure every project's Claude hooks point at this horizon.exe (it can move).
    load().then(fixHookPaths);
    // An installed Claude skill from an older Horizon is brought up to date.
    updateSkill();
    // roadmap.md and project.json are watched, so changes from Claude or your editor show up at once.
    const stopLive = startLiveUpdates();
    // log.jsonl feeds the Dashboard's activity cards and the drawer's History.
    const stopActivity = startActivity();
    // A fallback for anything the watcher missed (e.g. a project added by hand to config.json).
    const onFocus = () => useProjects.getState().load();
    window.addEventListener("focus", onFocus);
    return () => {
      stopLive();
      stopActivity();
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  // A new page starts at the top (the main column would otherwise keep the last page's scroll).
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [page, projectPath]);

  // Ctrl+, opens Settings, Ctrl+K opens Search and Ctrl+1…9 jumps to the sidebar's projects 1–9 (docs/SPEC.md → 8).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      // e.code, so it works whatever the keyboard layout (e.g. Thai) types for these keys.
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
      if (e.key === ",") {
        e.preventDefault();
        // Leave a field first, so what you typed there saves.
        (document.activeElement as HTMLElement | null)?.blur();
        useNav.getState().go("settings");
      } else if (e.code === "KeyK") {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        useSearch.getState().setOpen(true);
      } else if (digit) {
        e.preventDefault();
        // Not from under an open drawer, dialog or the Search popup.
        if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
        // The same list, in the same order, as the sidebar's Projects.
        const target = useProjects.getState().projects.filter((p) => p.meta.status !== "archived")[Number(digit) - 1];
        if (!target) return;
        (document.activeElement as HTMLElement | null)?.blur();
        useNav.getState().openProject(target.path);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  let crumbs;
  let body;
  if (page === "project") {
    crumbs = project ? (
      <>
        <ProjectFolderIcon color={project.meta.color} />
        {project.meta.name}
        {projectTab && (
          <>
            <ChevronRight className="size-3.5 text-subtle" strokeWidth={1.75} />
            <span className="text-foreground">{TAB_LABEL[projectTab]}</span>
          </>
        )}
      </>
    ) : null;
    body = project ? <ProjectPage project={project} /> : <Placeholder title="Project not found" />;
  } else {
    const Icon = pageIcons[page];
    crumbs = (
      <>
        <Icon className="size-4" strokeWidth={1.75} />
        {pageTitles[page]}
      </>
    );
    body =
      page === "dashboard" ? (
        <Dashboard />
      ) : page === "settings" ? (
        <SettingsPage />
      ) : page === "my-tasks" ? (
        <MyTasksPage />
      ) : (
        <ActivityPage />
      );
  }
  const welcome = page === "dashboard" && noProjects;

  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main ref={mainRef} className="min-w-0 flex-1 overflow-y-auto">
          {!welcome && (
            <PageBar
              crumbs={crumbs}
              actions={
                page === "dashboard" && (
                  <Button disabled={!canAdd} onClick={addFromPicker}>
                    <FolderPlus strokeWidth={1.75} />
                    Add project
                  </Button>
                )
              }
            />
          )}
          <ErrorBanner />
          {welcome ? <Welcome /> : body}
        </main>
      </div>
      <AddProjectDialog />
      <SearchDialog />
      <DraftRoadmapDialog />
    </div>
  );
}
