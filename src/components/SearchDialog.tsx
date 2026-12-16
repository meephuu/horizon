// Search (decided 2026-12-16): a Ctrl+K popup over the page that finds projects and tasks; Enter opens one.
// The v0.2 command palette grows from this.
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { search, type TaskHit } from "@/lib/projects/search";
import type { Project } from "@/lib/projects/model";
import { useNav } from "@/store/nav";
import { useProjects } from "@/store/projects";
import { showRoadmap, useRoadmapView } from "@/store/roadmapView";
import { ProjectFolderIcon } from "@/components/project-icons";
import { StatusDot } from "@/pages/project/parts";

export const useSearch = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

type Hit = { kind: "project"; project: Project } | ({ kind: "task" } & TaskHit);

function openHit(hit: Hit) {
  const { openProject } = useNav.getState();
  if (hit.kind === "project") {
    openProject(hit.project.path);
    return;
  }
  showRoadmap(hit.project.path);
  openProject(hit.project.path);
  useRoadmapView.getState().openDrawer(hit.project.path, hit.ref);
}

export function SearchDialog() {
  const open = useSearch((s) => s.open);
  const setOpen = useSearch((s) => s.setOpen);
  const projects = useProjects((s) => s.projects);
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
  const hits: Hit[] = [...results.projects.map((project) => ({ kind: "project" as const, project })), ...results.tasks.map((t) => ({ kind: "task" as const, ...t }))];
  const current = Math.min(active, Math.max(hits.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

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
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          <div className="flex items-center gap-2.5 border-b border-border px-4">
            <Search className="size-4 flex-none text-subtle" strokeWidth={1.75} />
            <input
              autoFocus
              value={query}
              placeholder="Search projects and tasks"
              aria-label="Search projects and tasks"
              aria-controls="search-results"
              aria-activedescendant={hits.length ? `search-hit-${current}` : undefined}
              className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && hits.length) {
                  e.preventDefault();
                  setActive((current + 1) % hits.length);
                } else if (e.key === "ArrowUp" && hits.length) {
                  e.preventDefault();
                  setActive((current - 1 + hits.length) % hits.length);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  choose(hits[current]);
                }
              }}
            />
            <span className="kbd">Esc</span>
          </div>

          {query.trim() &&
            (hits.length ? (
              <ul id="search-results" ref={listRef} role="listbox" aria-label="Results" className="max-h-[360px] overflow-y-auto p-1.5">
                {hits.map((hit, i) => {
                  const first = i === 0 || hits[i - 1].kind !== hit.kind;
                  return (
                    <li key={hit.kind === "project" ? `p-${hit.project.path}` : `t-${hit.project.path}-${hit.ref.milestone}-${hit.ref.item}`} role="presentation">
                      {first && <p className="px-2.5 pt-1.5 pb-1 text-2xs text-subtle">{hit.kind === "project" ? "Projects" : "Tasks"}</p>}
                      <div
                        id={`search-hit-${i}`}
                        data-index={i}
                        role="option"
                        aria-selected={i === current}
                        className={cn("flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2", i === current && "bg-muted")}
                        onMouseMove={() => i !== current && setActive(i)}
                        onClick={() => choose(hit)}
                      >
                        {hit.kind === "project" ? (
                          <>
                            <ProjectFolderIcon color={hit.project.meta.color} />
                            <span className="flex-1 truncate">{hit.project.meta.name}</span>
                          </>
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
            ))}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
