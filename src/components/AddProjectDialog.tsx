// The Add Project modal (docs/SPEC.md → Add Project modal), shown when a picked folder has no `.horizon/` yet.
// Decided 2026-12-15: one page, no steps. It shows what was found in the folder (git, stack tags, which also pick the
// starting type), name / type / colour, how the roadmap starts (empty, or imported from TODO.md / ROADMAP.md, never
// changing that file), and the two Claude switches (session logging on, CLAUDE.md rules off by default).
// A folder that already has `.horizon/` is added without this modal.
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Code2, FileText, GitBranch, GraduationCap, Palette, Sprout, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ProjectFolderArt } from "@/components/project-icons";
import { cn } from "@/lib/utils";
import { todayISO } from "@/lib/dates";
import { guessType, importedRoadmapText, importSummary, readTodo, type ImportPlan } from "@/lib/projects/importTodo";
import { COLOR_HEX, PROJECT_COLORS, TYPE_LABEL, newRoadmapText, type ProjectColor, type ProjectType } from "@/lib/projects/model";
import { setClaudeHooks, setClaudeRules } from "@/store/claude";
import { useProjects } from "@/store/projects";

const TYPE_ICONS: Record<ProjectType, LucideIcon> = { code: Code2, uni: GraduationCap, creative: Palette };

const label = "mb-1.5 block text-2xs font-medium text-muted-foreground";
const heading = "text-xs font-medium text-foreground";
const pill = "inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-2xs text-muted-foreground";

/** "empty", or the name of the file to import. */
type RoadmapStart = string;

function ImportPreview({ plan }: { plan: ImportPlan }) {
  return (
    <ul className="mt-2 space-y-0.5 border-l border-border pl-3 text-2xs text-muted-foreground">
      {plan.milestones.slice(0, 6).map((m) => (
        <li key={m.title} className="flex gap-1.5">
          <span className="truncate text-foreground">{m.title}</span>
          <span className="flex-none font-mono text-subtle">
            {m.tasks.length} {m.tasks.length === 1 ? "task" : "tasks"}
          </span>
        </li>
      ))}
      {plan.milestones.length > 6 && <li className="text-subtle">and {plan.milestones.length - 6} more</li>}
    </ul>
  );
}

function StartOption({
  on,
  disabled,
  onPick,
  icon: Icon,
  title,
  hint,
  children,
}: {
  on: boolean;
  disabled?: boolean;
  onPick: () => void;
  icon: LucideIcon;
  title: React.ReactNode;
  hint: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onPick}
      className={cn(
        "flex w-full items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        on ? "border-border-strong bg-muted" : "border-border enabled:hover:bg-muted/60",
      )}
    >
      <span
        className={cn(
          "mt-0.5 grid size-3.5 flex-none place-items-center rounded-full border",
          on ? "border-foreground/70" : "border-border-strong",
        )}
      >
        {on && <span className="size-1.5 rounded-full bg-foreground" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm text-foreground">
          <Icon className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.75} />
          {title}
        </span>
        <span className="mt-0.5 block text-2xs text-muted-foreground">{hint}</span>
        {children}
      </span>
    </button>
  );
}

function SwitchRow({ title, hint, checked, onChange }: { title: string; hint: React.ReactNode; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm text-foreground">{title}</p>
        <p className="mt-0.5 text-2xs text-muted-foreground">{hint}</p>
      </div>
      <div className="pt-0.5">
        <Switch label={title} checked={checked} onChange={onChange} />
      </div>
    </div>
  );
}

export function AddProjectDialog() {
  const current = useProjects((s) => s.pending);
  // While the modal fades out the folder is already gone from the store; keep showing it until then.
  const last = useRef(current);
  if (current) last.current = current;
  const pending = current ?? last.current;
  const confirm = useProjects((s) => s.confirmPending);
  const cancel = useProjects((s) => s.cancelPending);
  const changeFolder = useProjects((s) => s.addFromPicker);

  const [name, setName] = useState("");
  const [type, setType] = useState<ProjectType>("code");
  const [color, setColor] = useState<ProjectColor>("ember");
  const [start, setStart] = useState<RoadmapStart>("empty");
  const [hooks, setHooks] = useState(true);
  const [rules, setRules] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plans = useMemo(
    () => (pending?.info.importFiles ?? []).map((f) => ({ name: f.name, plan: readTodo(f.text) })),
    [pending],
  );

  // A new folder (also after "Change folder") starts over with what was found in it.
  useEffect(() => {
    if (!pending) return;
    setName(pending.name);
    setType(guessType(pending.info.stack));
    setColor(pending.color);
    setStart(plans.find((p) => p.plan.tasks > 0)?.name ?? "empty");
    setHooks(true);
    setRules(false);
    setSaving(false);
    setError(null);
  }, [pending, plans]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || saving || !current) return;
    const path = current.path;
    const chosen = plans.find((p) => p.name === start);
    const roadmap = chosen ? importedRoadmapText(chosen.plan, todayISO()) : newRoadmapText(todayISO());
    setSaving(true);
    setError(null);
    try {
      await confirm({ name, type, color, roadmap });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
      return;
    }
    // The project is added and open by now; a problem with these shows as its page banner.
    if (hooks) await setClaudeHooks(path, true);
    if (rules) await setClaudeRules(path, true);
  }

  const info = pending?.info;
  const detected = info ? info.isGit || info.stack.length > 0 : false;

  return (
    <Dialog open={current !== null} onOpenChange={(open) => !open && cancel()}>
      <DialogContent className="max-h-[calc(100vh-48px)] w-[min(520px,calc(100vw-32px))] overflow-y-auto">
        <form onSubmit={submit}>
          <div className="flex items-center gap-3 pr-8">
            <ProjectFolderArt color={color} className="h-[38px] w-[56px] flex-none" />
            <div className="min-w-0 flex-1">
              <DialogTitle>Add project</DialogTitle>
              <div className="mt-0.5 flex items-center gap-2">
                {/* Cut off at the start, so the folder's own name stays visible. */}
                <DialogDescription className="mt-0 truncate text-left font-mono [direction:rtl]" title={pending?.path}>
                  <bdi>{pending?.path}</bdi>
                </DialogDescription>
                <button
                  type="button"
                  className="flex-none text-2xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  onClick={changeFolder}
                >
                  Change folder
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Found in this folder">
            {info?.isGit && (
              <span className={pill}>
                <GitBranch className="size-3" strokeWidth={1.75} />
                git
              </span>
            )}
            {info?.stack.map((s) => (
              <span key={s} className={pill}>
                {s}
              </span>
            ))}
            {!detected && <span className="text-2xs text-subtle">No git repo or known project files found</span>}
          </div>

          <div className="mt-5 space-y-4">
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

            <div className="grid grid-cols-[1fr_auto] gap-4">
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
                <div className="flex h-8 items-center gap-1">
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
          </div>

          <section className="mt-5 border-t border-border pt-4" aria-labelledby="roadmap-start">
            <h3 id="roadmap-start" className={heading}>
              Roadmap
            </h3>
            <div role="radiogroup" aria-labelledby="roadmap-start" className="mt-2 space-y-1.5">
              <StartOption
                on={start === "empty"}
                onPick={() => setStart("empty")}
                icon={Sprout}
                title="Empty roadmap"
                hint="One milestone, v0.1, ready for tasks."
              />
              {plans.map(({ name: file, plan }) => (
                <StartOption
                  key={file}
                  on={start === file}
                  disabled={plan.tasks === 0}
                  onPick={() => setStart(file)}
                  icon={FileText}
                  title={
                    <>
                      Import from <span className="font-mono text-[13px]">{file}</span>
                    </>
                  }
                  hint={plan.tasks === 0 ? "No checkboxes found in it." : `${importSummary(plan)}. ${file} itself stays as it is.`}
                >
                  {start === file && plan.tasks > 0 && <ImportPreview plan={plan} />}
                </StartOption>
              ))}
            </div>
          </section>

          <section className="mt-5 space-y-3 border-t border-border pt-4" aria-labelledby="claude-setup">
            <h3 id="claude-setup" className={heading}>
              Claude Code
            </h3>
            <SwitchRow
              title="Log Claude's sessions"
              hint={
                <>
                  Adds 3 hooks to <span className="font-mono">.claude/settings.local.json</span> (this PC only), so the
                  Activity tab knows what Claude did.
                </>
              }
              checked={hooks}
              onChange={setHooks}
            />
            <SwitchRow
              title="Keep Claude rules in CLAUDE.md"
              hint={
                <>
                  Adds a short block to <span className="font-mono">CLAUDE.md</span> telling Claude to keep the roadmap up
                  to date. CLAUDE.md is often committed, so it's off to start.
                </>
              }
              checked={rules}
              onChange={setRules}
            />
          </section>

          {error && (
            <p role="alert" className="mt-4 rounded-sm border border-crimson/60 bg-crimson/10 px-2.5 py-2 text-xs text-foreground">
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-2xs text-subtle">
              Creates <span className="font-mono">.horizon/</span> here. Change any of this later in Settings.
            </p>
            <div className="flex flex-none gap-2">
              <DialogClose asChild>
                <Button type="button" variant="ghost">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" variant="sunset" disabled={!name.trim() || saving}>
                {saving ? "Adding…" : "Add project"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
