// Project → Settings (docs/SPEC.md → 5.6, design/project-settings.html): a left menu that follows the scroll, and
// cards for General, Folder, Claude integration, Git and Danger zone. Every change saves right away; typed text saves
// when you leave the field or press Enter (Esc puts the old text back).
// Decided 2026-12-07: Git only shows status (Horizon already keeps log.jsonl out of git); the project deadline is
// optional; Delete Horizon data moves .horizon/ to the Recycle Bin; the Claude switches stay in the Start Claude menu too.
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Code2,
  ExternalLink,
  FileClock,
  FileJson,
  FileText,
  FolderOpen,
  GitBranch,
  GraduationCap,
  Link2,
  LogOut,
  Palette,
  SlidersHorizontal,
  Terminal,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import * as api from "@/lib/projects/api";
import { withHooks } from "@/lib/projects/claudeHooks";
import { RULES_LINES } from "@/lib/projects/claudeRules";
import {
  CLAUDE_APP_MENU_LABEL,
  COLOR_HEX,
  PROJECT_COLORS,
  PROJECT_STATUSES,
  TYPE_LABEL,
  type MetaChanges,
  type Project,
  type ProjectStatus,
  type ProjectType,
} from "@/lib/projects/model";
import { ProjectFolderIcon } from "@/components/project-icons";
import { Button } from "@/components/ui/button";
import { DatePicker, dateLabel } from "@/components/ui/date-picker";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { setClaudeHooks, setClaudeRules, useClaudeApp } from "@/store/claude";
import { useEditor } from "@/store/editor";
import { deleteHorizonData, relinkProject } from "@/store/projectSettings";
import { updateProjectMeta, useProjects } from "@/store/projects";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const SECTIONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "folder", label: "Folder", icon: FolderOpen },
  { id: "claude", label: "Claude integration", icon: Terminal },
  { id: "git", label: "Git", icon: GitBranch },
  { id: "danger", label: "Danger zone", icon: AlertTriangle },
];
const sectionId = (id: string) => `settings-${id}`;

const TYPE_ICONS: Record<ProjectType, LucideIcon> = { code: Code2, uni: GraduationCap, creative: Palette };
const STATUS_LABEL: Record<ProjectStatus, string> = { active: "Active", paused: "Paused", done: "Done", archived: "Archived" };
const FILE_ICONS: Record<string, LucideIcon> = { "project.json": FileJson, "roadmap.md": FileText, "log.jsonl": FileClock };

function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// ── Building blocks ────────────────────────────────────────────────────────

function Card({ id, title, hint, danger, children }: { id: string; title: string; hint?: string; danger?: boolean; children: ReactNode }) {
  return (
    <section
      id={sectionId(id)}
      aria-labelledby={`${sectionId(id)}-title`}
      className={cn("scroll-mt-[104px] p-4", danger ? "rounded-xl border border-crimson/55 bg-card" : "card")}
    >
      <h2 id={`${sectionId(id)}-title`} className="text-sm font-semibold">
        {title}
      </h2>
      {hint && <p className="mt-0.5 text-2xs text-subtle">{hint}</p>}
      <div className="mt-3 [&>*:first-child]:border-t-0 [&>*:first-child]:pt-1">{children}</div>
    </section>
  );
}

function Row({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-4 border-t border-border py-3.5">
      <div>
        <p className="text-sm font-medium">{title}</p>
        {hint && <p className="mt-0.5 text-2xs text-subtle">{hint}</p>}
      </div>
      <div className="min-w-0 self-center">{children}</div>
    </div>
  );
}

/** A text field that saves when you leave it or press Enter. Esc puts the saved text back. */
function TextSetting({
  value,
  onSave,
  label,
  placeholder,
  required,
  disabled,
}: {
  value: string;
  onSave: (text: string) => void;
  label: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  // Follow the file (a reload, a change from elsewhere) unless you're typing.
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  const commit = () => {
    editing.current = false;
    const text = draft.trim();
    if (required && !text) {
      setDraft(value);
      return;
    }
    if (text !== value) onSave(text);
    setDraft(text);
  };
  return (
    <input
      aria-label={label}
      value={draft}
      placeholder={placeholder}
      disabled={disabled}
      onFocus={() => (editing.current = true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(value);
          editing.current = false;
          // Blur without saving: the draft is the saved value again.
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      className="h-8 w-full max-w-[360px] rounded-sm border border-border bg-background px-2.5 text-sm text-foreground transition-colors outline-none placeholder:text-subtle focus:border-border-strong disabled:opacity-50"
    />
  );
}

/** Segmented radio buttons (Type, Status). */
function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  icons,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  icons?: Partial<Record<T, LucideIcon>>;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex w-fit rounded-sm border border-border p-0.5 text-xs">
      {options.map((o) => {
        const Icon: LucideIcon | undefined = icons?.[o.value];
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => !on && onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xs px-2.5 py-1 transition-colors disabled:opacity-50",
              on ? "bg-muted text-foreground" : "text-muted-foreground enabled:hover:text-foreground",
            )}
          >
            {Icon && <Icon className="size-3.5" strokeWidth={1.75} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** "Show what it writes": the exact text behind a fold, with Copy. */
function ShowWhatItWrites({ file, text }: { file: string; text: string | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <details className="group mt-2">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-2xs text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3 transition-transform group-open:rotate-90" strokeWidth={1.75} />
        Show what it writes
      </summary>
      <div className="mt-2 overflow-hidden rounded-sm border border-border bg-background">
        <div className="flex items-center justify-between border-b border-border px-3 py-1.5 font-mono text-2xs text-subtle">
          <span>{file}</span>
          {text !== null && (
            <button
              type="button"
              className="font-sans hover:text-foreground"
              onClick={async () => {
                await navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          )}
        </div>
        <pre className="px-3 py-2.5 font-mono text-2xs leading-[17px] break-words whitespace-pre-wrap text-muted-foreground">{text ?? "…"}</pre>
      </div>
    </details>
  );
}

// ── Left menu ──────────────────────────────────────────────────────────────

/**
 * The menu marks the last section whose top has passed the upper third of the view (the bottom: the last one).
 * A clicked item stays marked until you scroll yourself: near the end of the page a section can't reach the top,
 * so the scroll position alone would mark the one after it.
 */
function SettingsMenu({ saved }: { saved: { text: string; error: boolean } | null }) {
  const ref = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState(SECTIONS[0].id);
  const clicked = useRef(false);

  useEffect(() => {
    const main = ref.current?.closest("main");
    if (!main) return;
    const mark = () => {
      if (clicked.current) return;
      const line = main.getBoundingClientRect().top + main.clientHeight * 0.35;
      let i = 0;
      SECTIONS.forEach((s, k) => {
        const el = document.getElementById(sectionId(s.id));
        if (el && el.getBoundingClientRect().top <= line) i = k;
      });
      if (main.scrollTop + main.clientHeight >= main.scrollHeight - 4) i = SECTIONS.length - 1;
      setCurrent(SECTIONS[i].id);
    };
    // Scrolling by wheel, keys or the scrollbar hands the menu back to the scroll position.
    const release = () => (clicked.current = false);
    mark();
    main.addEventListener("scroll", mark, { passive: true });
    main.addEventListener("wheel", release, { passive: true });
    main.addEventListener("pointerdown", release);
    window.addEventListener("keydown", release);
    return () => {
      main.removeEventListener("scroll", mark);
      main.removeEventListener("wheel", release);
      main.removeEventListener("pointerdown", release);
      window.removeEventListener("keydown", release);
    };
  }, []);

  return (
    <nav ref={ref} aria-label="Settings sections" className="min-[1000px]:sticky min-[1000px]:top-[104px] min-[1000px]:self-start">
      <ul className="space-y-px text-sm">
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={current === id}
              onClick={() => {
                setCurrent(id);
                clicked.current = true;
                document.getElementById(sectionId(id))?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors",
                current === id ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" strokeWidth={1.75} />
              {label}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-center gap-1.5 px-2.5 text-2xs text-subtle">
        <Check className="size-3" strokeWidth={1.75} />
        Changes save on their own
      </p>
      <p
        role="status"
        className={cn(
          "mt-1 min-h-4 px-2.5 text-2xs transition-opacity duration-150 ease-out",
          saved ? "opacity-100" : "opacity-0",
          saved?.error ? "text-ember" : "font-mono text-muted-foreground",
        )}
      >
        {saved?.text}
      </p>
    </nav>
  );
}

// ── Sections ───────────────────────────────────────────────────────────────

function General({ project, save, canEdit }: { project: Project; save: (c: MetaChanges) => void; canEdit: boolean }) {
  const { meta } = project;
  const readOnly =
    project.problem?.kind === "missing-folder"
      ? "The folder wasn't found, so these are read-only. Relink it under Folder."
      : "project.json can't be read right now, so these are read-only.";
  return (
    <Card id="general" title="General" hint={canEdit ? undefined : readOnly}>
      <Row title="Name" hint="Shown in the sidebar and on the dashboard.">
        <TextSetting label="Name" value={meta.name} required disabled={!canEdit} onSave={(name) => save({ name })} />
      </Row>
      <Row title="Description" hint="One line about the project.">
        <TextSetting
          label="Description"
          value={meta.description ?? ""}
          placeholder="What is it?"
          disabled={!canEdit}
          onSave={(d) => save({ description: d || undefined })}
        />
      </Row>
      <Row title="Type" hint="Shown under the project's name.">
        <Segmented
          label="Type"
          options={(Object.keys(TYPE_LABEL) as ProjectType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
          icons={TYPE_ICONS}
          value={meta.type}
          disabled={!canEdit}
          onChange={(type) => save({ type })}
        />
      </Row>
      <Row title="Colour" hint="The folder icon and dot for this project.">
        <div className="flex items-center gap-4">
          <div role="radiogroup" aria-label="Colour" className="flex items-center gap-2.5">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={meta.color === c}
                aria-label={c}
                title={c}
                disabled={!canEdit}
                onClick={() => meta.color !== c && save({ color: c })}
                className={cn(
                  "size-[22px] rounded-full outline-offset-2 transition-[outline-color] disabled:opacity-50",
                  meta.color === c ? "outline-2 outline-foreground" : "outline-2 outline-transparent hover:outline-border-strong",
                )}
                style={{ background: COLOR_HEX[c] }}
              />
            ))}
          </div>
          <span className="flex items-center gap-2 rounded-sm border border-border px-2 py-1 text-2xs text-muted-foreground">
            <ProjectFolderIcon color={meta.color} />
            {meta.name}
          </span>
        </div>
      </Row>
      <Row title="Status" hint="Paused, done and archived projects leave the Active list.">
        <Segmented
          label="Status"
          options={PROJECT_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
          value={meta.status}
          disabled={!canEdit}
          onChange={(status) => save({ status })}
        />
      </Row>
      <Row title="Deadline" hint="Optional, for the whole project. Milestones have their own due dates.">
        <div className="flex items-center gap-1">
          <DatePicker
            label="Project deadline"
            value={meta.deadline}
            placeholder="No deadline"
            disabled={!canEdit}
            className="h-8 border border-border px-3"
            onChange={(deadline) => save({ deadline })}
          />
          {meta.deadline && canEdit && (
            <Button variant="ghost" size="sm" className="h-8" onClick={() => save({ deadline: undefined })} aria-label={`Clear the deadline (${dateLabel(meta.deadline)})`}>
              Clear
            </Button>
          )}
        </div>
      </Row>
    </Card>
  );
}

function Folder({ project, onError }: { project: Project; onError: (text: string) => void }) {
  const missing = project.problem?.kind === "missing-folder";
  const [files, setFiles] = useState<api.HorizonFile[] | null>(null);
  const [busy, setBusy] = useState(false);

  // Sizes change with every save, so read them again whenever the project does.
  useEffect(() => {
    let live = true;
    if (missing) setFiles(null);
    else api.horizonFiles(project.path).then((f) => live && setFiles(f), () => live && setFiles(null));
    return () => {
      live = false;
    };
  }, [project, missing]);

  const run = async (what: () => Promise<unknown>) => {
    try {
      await what();
    } catch (e) {
      onError(message(e));
    }
  };

  return (
    <Card id="folder" title="Folder">
      <Row title="Location" hint="Moved the folder? Relink it here.">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "flex h-8 min-w-0 items-center gap-2 rounded-sm border bg-background px-2.5 font-mono text-xs",
              missing ? "border-crimson/60 text-foreground" : "border-border text-muted-foreground",
            )}
          >
            <FolderOpen className="size-3.5 flex-none text-subtle" strokeWidth={1.75} />
            <span className="truncate" title={project.path}>
              {project.path}
            </span>
          </span>
          <Button disabled={missing} onClick={() => run(() => api.showFolder(project.path))}>
            <ExternalLink strokeWidth={1.75} />
            Open
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await run(() => relinkProject(project.path));
              setBusy(false);
            }}
          >
            <Link2 strokeWidth={1.75} />
            Relink
          </Button>
        </div>
        {missing && <p className="mt-2 text-2xs text-ember">This folder wasn't found. If you moved it, Relink and pick where it is now.</p>}
      </Row>
      <Row title="Horizon files" hint="Plain files inside your project.">
        {missing ? (
          <p className="text-xs text-subtle">Not available while the folder is missing.</p>
        ) : (
          <ul className="max-w-[420px] space-y-1 font-mono text-xs">
            {(files ?? []).map((f) => {
              const Icon = FILE_ICONS[f.name] ?? FileText;
              return (
                <li key={f.name} className="flex items-center gap-2 rounded-sm bg-muted px-2.5 py-1.5">
                  <Icon className="size-3.5 flex-none text-subtle" strokeWidth={1.75} />
                  <span className="flex-1 truncate">.horizon/{f.name}</span>
                  {f.bytes === null ? (
                    <span className="font-sans text-2xs text-subtle">not created yet</span>
                  ) : (
                    <>
                      <span className="text-2xs text-subtle">{sizeText(f.bytes)}</span>
                      <button
                        type="button"
                        className="font-sans text-2xs text-muted-foreground hover:text-foreground"
                        title={`Open .horizon/${f.name} in VS Code`}
                        onClick={() => run(() => api.openHorizonFile(project.path, f.name))}
                      >
                        Open
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Row>
    </Card>
  );
}

function ClaudeIntegration({ project, canEdit }: { project: Project; canEdit: boolean }) {
  const app = useClaudeApp();
  const [busy, setBusy] = useState<"rule" | "hooks" | null>(null);
  const [hooksText, setHooksText] = useState<string | null>(null);
  const { rule, hooks } = project.meta.claude;

  // What the hooks look like with this horizon.exe, in an otherwise empty settings.local.json.
  useEffect(() => {
    api.horizonExe().then(
      (exe) => {
        const r = withHooks(null, exe);
        setHooksText(r.ok ? r.text : null);
      },
      () => setHooksText(null),
    );
  }, []);

  const flip = async (key: "rule" | "hooks", on: boolean) => {
    setBusy(key);
    await (key === "rule" ? setClaudeRules : setClaudeHooks)(project.path, on);
    setBusy(null);
  };
  const disabled = !canEdit || project.problem?.kind === "missing-folder";

  return (
    <Card id="claude" title="Claude integration" hint="Turning one off removes exactly what Horizon added, and nothing else.">
      <Row title="CLAUDE.md rule" hint="Tells Claude to keep the roadmap up to date while it works.">
        <div className="flex items-center gap-3">
          <Switch label="CLAUDE.md rule" checked={rule} disabled={disabled || busy !== null} onChange={(on) => flip("rule", on)} />
          <span className="text-xs text-muted-foreground">
            {rule ? (
              <>
                On · block added to <span className="font-mono">CLAUDE.md</span>
              </>
            ) : (
              "Off · nothing written"
            )}
          </span>
        </div>
        <ShowWhatItWrites file="CLAUDE.md · between the horizon markers" text={RULES_LINES.join("\n")} />
      </Row>
      <Row title="Activity hooks" hint="Log Claude's sessions and file edits for the Activity tab.">
        <div className="flex items-center gap-3">
          <Switch label="Activity hooks" checked={hooks} disabled={disabled || busy !== null} onChange={(on) => flip("hooks", on)} />
          <span className="text-xs text-muted-foreground">
            {hooks ? (
              <>
                On · 3 hooks in <span className="font-mono">.claude/settings.local.json</span>
              </>
            ) : (
              "Off · nothing written"
            )}
          </span>
        </div>
        <ShowWhatItWrites file=".claude/settings.local.json · merged with your own hooks" text={hooksText} />
      </Row>
      <Row title="Where Claude opens" hint="For Start Claude and Work on it.">
        <p className="text-xs text-muted-foreground">
          {CLAUDE_APP_MENU_LABEL[app]}, for every project · change it in the Start Claude menu
        </p>
      </Row>
    </Card>
  );
}

function Git({ project }: { project: Project }) {
  const missing = project.problem?.kind === "missing-folder";
  const [state, setState] = useState<{ branch: string | null; isRepo: boolean; logIgnored: boolean | null } | null>(null);

  useEffect(() => {
    let live = true;
    if (missing) return;
    Promise.all([api.gitStatus(project.path), api.gitIgnores(project.path, ".horizon/log.jsonl")]).then(
      ([st, ignored]) => live && setState({ branch: st.branch, isRepo: st.isRepo, logIgnored: ignored }),
      () => live && setState({ branch: null, isRepo: false, logIgnored: null }),
    );
    return () => {
      live = false;
    };
  }, [project.path, missing]);

  return (
    <Card id="git" title="Git">
      <Row title="Repository" hint="Horizon only reads git. Overview hides its Git card when there's no repo.">
        <p className="text-xs text-muted-foreground">
          {missing ? (
            "Not available while the folder is missing."
          ) : !state ? (
            "Checking…"
          ) : !state.isRepo ? (
            "Not a git repo"
          ) : (
            <>
              Git repo found · branch <span className="font-mono text-foreground">{state.branch ?? "detached"}</span>
            </>
          )}
        </p>
      </Row>
      {state?.isRepo && state.logIgnored !== null && (
        <Row title="Activity log in git" hint="The log changes often and stays on this computer.">
          <p className="text-xs text-muted-foreground">
            {state.logIgnored ? (
              <>
                <span className="font-mono">.horizon/log.jsonl</span> is kept out of commits
              </>
            ) : (
              <>
                <span className="font-mono">.horizon/log.jsonl</span> isn't ignored by git, so it can end up in your commits
              </>
            )}
          </p>
        </Row>
      )}
    </Card>
  );
}

function DeleteDialog({ project, open, onOpenChange }: { project: Project; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setTyped("");
      setError(null);
      setBusy(false);
    }
  }, [open]);
  const name = project.meta.name;
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (typed !== name || busy) return;
            setBusy(true);
            setError(null);
            try {
              await deleteHorizonData(project.path);
            } catch (err) {
              setError(message(err));
              setBusy(false);
            }
          }}
        >
          <DialogTitle className="pr-8">Delete Horizon data for “{name}”?</DialogTitle>
          <DialogDescription className="sr-only">Moves Horizon's files for this project to the Recycle Bin.</DialogDescription>
          <p className="mt-2 text-sm text-muted-foreground">This removes:</p>
          <ul className="mt-1.5 space-y-1 font-mono text-xs text-muted-foreground">
            <li>· .horizon/ (roadmap, project info, activity log)</li>
            <li>· the Horizon block in CLAUDE.md</li>
            <li>· Horizon's hooks in .claude/settings.local.json</li>
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">
            <span className="font-mono">.horizon/</span> goes to the Recycle Bin, so you can put it back from there. Your code and other
            files are not touched, and the project leaves Horizon.
          </p>
          <label htmlFor="delete-confirm" className="mt-4 block text-2xs text-subtle">
            Type <span className="font-mono text-foreground">{name}</span> to confirm
          </label>
          <input
            id="delete-confirm"
            autoFocus
            autoComplete="off"
            value={typed}
            placeholder={name}
            onChange={(e) => setTyped(e.target.value)}
            className="mt-1.5 h-8 w-full rounded-sm border border-border bg-background px-2.5 text-sm text-foreground outline-none placeholder:text-subtle focus:border-border-strong"
          />
          {error && (
            <p role="alert" className="mt-3 rounded-sm border border-crimson/60 bg-crimson/10 px-2.5 py-2 text-xs text-foreground">
              {error}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={typed !== name || busy} className="enabled:border-crimson enabled:bg-crimson enabled:text-core">
              <Trash2 strokeWidth={1.75} />
              {busy ? "Deleting…" : "Delete data"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DangerZone({ project }: { project: Project }) {
  const remove = useProjects((s) => s.remove);
  const [confirming, setConfirming] = useState(false);
  // Needs the folder (CLAUDE.md, hooks) and a .horizon/ to delete.
  const canDelete = project.problem?.kind !== "missing-folder" && project.problem?.kind !== "not-set-up";
  return (
    <Card id="danger" title="Danger zone" danger>
      <Row title="Remove from Horizon" hint="Stops tracking this project.">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => remove(project.path)}>
            <LogOut strokeWidth={1.75} />
            Remove from Horizon
          </Button>
          <span className="text-2xs text-subtle">
            Keeps every file, including <span className="font-mono">.horizon/</span>. You can add it back later.
          </span>
        </div>
      </Row>
      <Row title="Delete Horizon data" hint="To the Recycle Bin.">
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!canDelete} className="border-crimson/70 text-[#E8828F] hover:bg-crimson/15" onClick={() => setConfirming(true)}>
            <Trash2 className="text-[#E8828F]" strokeWidth={1.75} />
            Delete Horizon data
          </Button>
          <span className="text-2xs text-subtle">
            Removes <span className="font-mono">.horizon/</span>, the CLAUDE.md block and the hooks. Your own files stay.
          </span>
        </div>
      </Row>
      <DeleteDialog project={project} open={confirming} onOpenChange={setConfirming} />
    </Card>
  );
}

// ── The tab ────────────────────────────────────────────────────────────────

export function SettingsTab({ project }: { project: Project }) {
  const showNotice = useEditor((s) => s.showNotice);
  const [saved, setSaved] = useState<{ text: string; error: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const flash = (text: string, error = false) => {
    setSaved({ text, error });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaved(null), error ? 4000 : 1600);
  };
  const onError = (text: string) => {
    showNotice(project.path, { kind: "error", text });
    flash(text, true);
  };
  const save = async (changes: MetaChanges) => {
    try {
      await updateProjectMeta(project.path, changes);
      flash("Saved to project.json");
    } catch (e) {
      onError(`Couldn't save project.json: ${message(e)}`);
    }
  };

  // project.json has to be readable to change it (as for the Claude switches).
  const canEdit = project.problem === null || project.problem.kind === "missing-roadmap" || project.problem.kind === "roadmap-error";

  return (
    <div className="max-w-[1640px] px-6 pt-4 pb-[35vh]">
      <div className="grid grid-cols-1 gap-6 min-[1000px]:grid-cols-[200px_minmax(0,820px)]">
        <SettingsMenu saved={saved} />
        <div className="space-y-3">
          <General project={project} save={save} canEdit={canEdit} />
          <Folder project={project} onError={onError} />
          <ClaudeIntegration project={project} canEdit={canEdit} />
          <Git project={project} />
          <DangerZone project={project} />
        </div>
      </div>
    </div>
  );
}
