import { useEffect, useState, type FormEvent } from "react";
import { Code2, GraduationCap, Palette, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ProjectFolderArt } from "@/components/project-icons";
import { cn } from "@/lib/utils";
import { COLOR_HEX, PROJECT_COLORS, TYPE_LABEL, type ProjectColor, type ProjectType } from "@/lib/projects/model";
import { setClaudeHooks } from "@/store/claude";
import { useProjects } from "@/store/projects";

const TYPE_ICONS: Record<ProjectType, LucideIcon> = { code: Code2, uni: GraduationCap, creative: Palette };

const label = "mb-1.5 block text-2xs font-medium text-muted-foreground";

/**
 * Shown when a picked folder has no `.horizon/` yet. Kept small on purpose: name, type, colour.
 * The full Add Project modal (stack detection, TODO.md import, Claude toggles) comes in Step 4.
 */
export function AddProjectDialog() {
  const pending = useProjects((s) => s.pending);
  const confirm = useProjects((s) => s.confirmPending);
  const cancel = useProjects((s) => s.cancelPending);

  const [name, setName] = useState("");
  const [type, setType] = useState<ProjectType>("code");
  const [color, setColor] = useState<ProjectColor>("ember");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pending) return;
    setName(pending.name);
    setType("code");
    setColor(pending.color);
    setSaving(false);
    setError(null);
  }, [pending]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || saving || !pending) return;
    const path = pending.path;
    setSaving(true);
    setError(null);
    try {
      await confirm({ name, type, color });
      // New projects log Claude's sessions from the start (decided 2026-12-07), so Claude's roadmap changes are
      // credited to Claude. A problem shows as the project page's banner; the project is added either way.
      await setClaudeHooks(path, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  return (
    <Dialog open={pending !== null} onOpenChange={(open) => !open && cancel()}>
      <DialogContent>
        <form onSubmit={submit}>
          <div className="flex items-center gap-3 pr-8">
            <ProjectFolderArt color={color} className="h-[38px] w-[56px]" />
            <div className="min-w-0">
              <DialogTitle>Add project</DialogTitle>
              <DialogDescription className="truncate font-mono" title={pending?.path}>
                {pending?.path}
              </DialogDescription>
            </div>
          </div>

          <p className="mt-4 text-xs text-muted-foreground">
            Horizon will create a <span className="font-mono text-foreground">.horizon</span> folder here with{" "}
            <span className="font-mono text-foreground">project.json</span> and a{" "}
            <span className="font-mono text-foreground">roadmap.md</span> that has one milestone, v0.1. It also adds hooks to{" "}
            <span className="font-mono text-foreground">.claude/settings.local.json</span> so Claude's sessions are logged (turn
            this off in the project's Settings).
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="project-name" className={label}>
                Name
              </label>
              <input
                id="project-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-8 w-full rounded-sm border border-border bg-background px-2.5 text-sm text-foreground transition-colors outline-none placeholder:text-subtle focus:border-border-strong focus-visible:outline-none"
                placeholder="Project name"
              />
            </div>

            <div role="radiogroup" aria-labelledby="project-type-label">
              <span id="project-type-label" className={label}>
                Type
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(TYPE_LABEL) as ProjectType[]).map((t) => {
                  const Icon = TYPE_ICONS[t];
                  const on = type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setType(t)}
                      className={cn(
                        "inline-flex h-8 items-center justify-center gap-1.5 rounded-sm border text-sm transition-colors",
                        on ? "border-border-strong bg-muted text-foreground" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3.5" strokeWidth={1.75} />
                      {TYPE_LABEL[t]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div role="radiogroup" aria-labelledby="project-color-label">
              <span id="project-color-label" className={label}>
                Colour
              </span>
              <div className="flex gap-2">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color === c}
                    aria-label={c}
                    title={c}
                    onClick={() => setColor(c)}
                    className={cn(
                      "grid size-7 place-items-center rounded-full border transition-colors",
                      color === c ? "border-foreground/70" : "border-transparent hover:border-border-strong",
                    )}
                  >
                    <span className="size-4 rounded-full" style={{ background: COLOR_HEX[c] }} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-sm border border-crimson/60 bg-crimson/10 px-2.5 py-2 text-xs text-foreground">
              {error}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="sunset" disabled={!name.trim() || saving}>
              {saving ? "Adding…" : "Add project"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
