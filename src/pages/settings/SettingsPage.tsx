// Settings (global; docs/SPEC.md → 5.7): opened from the sidebar or with Ctrl+,. Same look as the project Settings tab.
// Saved in config.json under `settings`; every other field in the file is kept.
// Decided 2026-12-07: Claude Code has where it opens + the prompt template (no custom path or version check yet); a
// broken template is saved but shown with a warning, and the default is copied until it's fixed; Editor only shows
// the VS Code that was found (choosing another editor comes later); Shortcuts is a read-only list.
import { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { AppWindow, Code2, Info, Keyboard, RotateCcw, Terminal, type LucideIcon } from "lucide-react";
import logo from "@/assets/horizon-logo-glow.svg";
import { cn } from "@/lib/utils";
import * as api from "@/lib/projects/api";
import { CLAUDE_APPS, CLAUDE_APP_MENU_LABEL, type ClaudeApp } from "@/lib/projects/model";
import { claudePrompt, DEFAULT_PROMPT_TEMPLATE, PROMPT_PLACEHOLDERS, promptTemplateIssue } from "@/lib/projects/prompt";
import { Card, Row, Segmented, SettingsLayout, SettingsMenu, useSavedNote, type SettingsSection } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/pages/project/parts";
import { useSkill } from "@/store/skill";
import { saveSettings, setClaudeApp, useClaudeApp, usePromptTemplate } from "@/store/claude";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const SECTIONS: SettingsSection[] = [
  { id: "claude", label: "Claude Code", icon: Terminal },
  { id: "editor", label: "Editor", icon: Code2 },
  { id: "shortcuts", label: "Shortcuts", icon: Keyboard },
  { id: "about", label: "About", icon: Info },
];

const APP_ICONS: Record<ClaudeApp, LucideIcon> = { vscode: Code2, desktop: AppWindow, terminal: Terminal };

/** The task the preview fills in. */
const SAMPLE_TASK = { id: "t12", title: "Add a dark mode switch", milestone: "v0.1 MVP" };

type Flash = (text: string, error?: boolean) => void;

/** Where VS Code was found: `undefined` while looking, `null` when it wasn't. */
function useVscodePath() {
  const [path, setPath] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    api.vscodePath().then(
      (p) => live && setPath(p),
      () => live && setPath(null),
    );
    return () => {
      live = false;
    };
  }, []);
  return path;
}

// ── Claude Code ────────────────────────────────────────────────────────────

function WhereClaudeOpens({ flash, vscode }: { flash: Flash; vscode: string | null | undefined }) {
  const app = useClaudeApp();
  return (
    <Row title="Where Claude opens" hint="For Start Claude and Work on it, in every project.">
      <Segmented
        label="Where Claude opens"
        options={CLAUDE_APPS.map((a) => ({ value: a, label: CLAUDE_APP_MENU_LABEL[a] }))}
        icons={APP_ICONS}
        value={app}
        onChange={async (a) => {
          try {
            await setClaudeApp(a);
            flash("Saved to config.json");
          } catch (e) {
            flash(`Couldn't save config.json: ${message(e)}`, true);
          }
        }}
      />
      <p className={cn("mt-2 text-2xs", app === "vscode" && vscode === null ? "text-ember" : "text-subtle")}>
        {app === "vscode" &&
          (vscode === null
            ? "VS Code wasn't found. Install it, or pick the Claude desktop app or Terminal."
            : "Opens the project in VS Code, then a new Claude tab in that window.")}
        {app === "desktop" && "Opens a new Claude Code session in the app. Pick the project folder there: the app can't be told which one."}
        {app === "terminal" && (
          <>
            Runs <span className="font-mono">claude</span> in the project folder, in Windows Terminal (or PowerShell).
          </>
        )}
      </p>
    </Row>
  );
}

/**
 * The prompt template: a text box that saves when you leave it or press Enter (Esc puts the saved text back).
 * Placeholder buttons type at the cursor. The preview shows what Copy prompt would copy right now.
 */
function PromptTemplate({ flash }: { flash: Flash }) {
  const saved = usePromptTemplate();
  const value = saved ?? DEFAULT_PROMPT_TEMPLATE;
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);

  const store = async (text: string | undefined) => {
    if (text === saved) return;
    try {
      await saveSettings({ promptTemplate: text });
      flash("Saved to config.json");
    } catch (e) {
      flash(`Couldn't save config.json: ${message(e)}`, true);
    }
  };

  const commit = () => {
    editing.current = false;
    const text = draft.trim();
    // Empty or the default itself: nothing saved, so a better default in a later Horizon reaches you.
    const next = !text || text === DEFAULT_PROMPT_TEMPLATE ? undefined : text;
    setDraft(next ?? DEFAULT_PROMPT_TEMPLATE);
    store(next);
  };

  const insert = (placeholder: string) => {
    const el = box.current;
    if (!el) return;
    const focused = document.activeElement === el;
    const start = focused ? el.selectionStart : draft.length;
    const end = focused ? el.selectionEnd : draft.length;
    const text = `{${placeholder}}`;
    editing.current = true;
    setDraft(draft.slice(0, start) + text + draft.slice(end));
    el.focus();
    requestAnimationFrame(() => el.setSelectionRange(start + text.length, start + text.length));
  };

  const issue = promptTemplateIssue(draft);

  return (
    <Row title="Task prompt" hint="Copied by Work on it and Copy prompt. Line breaks become spaces." top>
      <textarea
        ref={box}
        aria-label="Task prompt template"
        value={draft}
        rows={3}
        spellCheck={false}
        onFocus={() => (editing.current = true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") {
            setDraft(value);
            editing.current = false;
            const el = e.currentTarget;
            requestAnimationFrame(() => el.blur());
          }
        }}
        className={cn(
          "block w-full resize-y rounded-sm border bg-background px-2.5 py-2 font-mono text-xs leading-[18px] text-foreground transition-colors outline-none",
          issue ? "border-ember/70" : "border-border focus:border-border-strong",
        )}
      />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="mr-0.5 text-2xs text-subtle">Insert</span>
        {PROMPT_PLACEHOLDERS.map((p) => (
          <button
            key={p}
            type="button"
            // Keep the cursor where it is in the text box.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert(p)}
            className="rounded-xs border border-border px-1.5 py-0.5 font-mono text-2xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {`{${p}}`}
          </button>
        ))}
        {saved !== undefined && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-6 text-2xs"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editing.current = false;
              setDraft(DEFAULT_PROMPT_TEMPLATE);
              store(undefined);
            }}
          >
            <RotateCcw className="size-3" strokeWidth={1.75} />
            Reset to default
          </Button>
        )}
      </div>
      {issue && (
        <p role="alert" className="mt-2 text-2xs text-ember">
          {issue} Until it's fixed, the default prompt is copied.
        </p>
      )}
      <div className="mt-3 overflow-hidden rounded-sm border border-border bg-background">
        <p className="border-b border-border px-3 py-1.5 text-2xs text-subtle">
          Preview · task <span className="font-mono">#{SAMPLE_TASK.id}</span> “{SAMPLE_TASK.title}” in {SAMPLE_TASK.milestone}
        </p>
        <p className="px-3 py-2.5 font-mono text-2xs leading-[17px] break-words text-muted-foreground">{claudePrompt(SAMPLE_TASK, draft)}</p>
      </div>
    </Row>
  );
}

/** Horizon's Claude skill (SPEC 4.5): what's installed, and Install / Update / Replace / Remove. */
function ClaudeSkill({ flash }: { flash: Flash }) {
  const { state, path, error, load, install, remove } = useSkill();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (what: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await what();
      flash(done);
    } catch (e) {
      flash(message(e), true);
    }
    setBusy(false);
  };

  const notOurs = state === "changed" || state === "other";
  const text = {
    missing: "Not installed",
    current: "Installed · up to date",
    outdated: "Installed · an update is ready",
    changed: "Installed · you changed this copy, so Horizon leaves it alone",
    other: "A skill named horizon is there, but Horizon didn't write it",
  };
  return (
    <Row title="Horizon skill" hint="Teaches every Claude session how your roadmaps work, even without the CLAUDE.md rule.">
      <div className="flex flex-wrap items-center gap-2">
        <p className={cn("mr-1 text-xs", error ? "text-ember" : "text-muted-foreground")}>{error ?? (state ? text[state] : "Looking…")}</p>
        {state === "missing" && (
          <Button size="sm" disabled={busy} onClick={() => run(install, "Skill installed")}>
            Install
          </Button>
        )}
        {state === "outdated" && (
          <Button size="sm" disabled={busy} onClick={() => run(install, "Skill updated")}>
            Update
          </Button>
        )}
        {notOurs && (
          <Button size="sm" disabled={busy} onClick={() => setConfirm(true)}>
            Replace
          </Button>
        )}
        {(state === "current" || state === "outdated") && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(remove, "Skill removed")}>
            Remove
          </Button>
        )}
      </div>
      {path && (
        <p className="mt-1.5 truncate font-mono text-2xs text-subtle" title={path}>
          {path}
        </p>
      )}
      <p className="mt-1.5 text-2xs text-subtle">Horizon keeps its own copy up to date when it starts.</p>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Replace this skill?"
        description="Horizon's version takes its place. The one that's there now goes to the Recycle Bin."
        confirmLabel="Replace"
        onConfirm={() => run(install, "Skill replaced")}
      />
    </Row>
  );
}

// ── Other sections ─────────────────────────────────────────────────────────

function Editor({ vscode }: { vscode: string | null | undefined }) {
  return (
    <Card id="editor" title="Editor">
      <Row title="Open projects in" hint="For Open in VS Code and opening Horizon's files.">
        <p className="text-xs text-muted-foreground">
          {vscode === undefined ? "Looking for VS Code…" : vscode === null ? <span className="text-ember">VS Code wasn't found</span> : "VS Code"}
        </p>
        {vscode && (
          <p className="mt-1 truncate font-mono text-2xs text-subtle" title={vscode}>
            {vscode}
          </p>
        )}
        <p className="mt-2 text-2xs text-subtle">Choosing another editor comes later.</p>
      </Row>
    </Card>
  );
}

const SHORTCUTS: { keys: string[][]; action: string; where: string }[] = [
  { keys: [["Ctrl", "K"]], action: "Search, or run a command", where: "Anywhere" },
  { keys: [["Ctrl", "1…9"]], action: "Open a project by its place in the sidebar", where: "Anywhere" },
  { keys: [["Ctrl", ","]], action: "Open Settings", where: "Anywhere" },
  { keys: [["Esc"]], action: "Close the task drawer or a dialog", where: "Anywhere" },
  { keys: [["Alt", "↑"], ["Alt", "↓"]], action: "Move the focused project up or down", where: "Sidebar" },
  { keys: [["N"]], action: "New task", where: "Roadmap" },
  { keys: [["Ctrl", "Z"]], action: "Undo", where: "Roadmap" },
  { keys: [["Ctrl", "Shift", "Z"], ["Ctrl", "Y"]], action: "Redo", where: "Roadmap" },
  { keys: [["Alt", "↑"], ["Alt", "↓"]], action: "Move the focused task up or down", where: "Roadmap" },
  { keys: [["Alt", "←"], ["Alt", "→"]], action: "Move the focused card to the next column", where: "Board" },
];

function Shortcuts() {
  return (
    <Card id="shortcuts" title="Shortcuts" hint="Can't be changed yet.">
      <ul className="text-sm">
        {SHORTCUTS.map((s) => (
          <li key={`${s.where} ${s.action}`} className="grid grid-cols-[200px_minmax(0,1fr)_auto] items-center gap-4 border-t border-border py-2.5 first:border-t-0 first:pt-1">
            <span className="flex flex-wrap items-center gap-1.5">
              {s.keys.map((combo, i) => (
                <span key={i} className="flex items-center gap-1">
                  {i > 0 && <span className="mr-0.5 text-2xs text-subtle">or</span>}
                  {combo.map((k) => (
                    <kbd key={k} className="kbd">
                      {k}
                    </kbd>
                  ))}
                </span>
              ))}
            </span>
            <span className="text-muted-foreground">{s.action}</span>
            <span className="text-2xs text-subtle">{s.where}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function About() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    getVersion().then(setVersion, () => setVersion(null));
  }, []);
  return (
    <Card id="about" title="About">
      <div className="flex items-center gap-4 pt-1">
        <img src={logo} alt="" className="h-14 w-24 flex-none object-cover" />
        <div>
          <p className="text-sm font-semibold">Horizon</p>
          <p className="font-mono text-2xs text-subtle">{version ? `Version ${version}` : "Version …"}</p>
          <p className="mt-1 text-xs text-muted-foreground">Roadmaps for your hobby projects, kept up to date with Claude Code.</p>
        </div>
      </div>
    </Card>
  );
}

// ── The page ───────────────────────────────────────────────────────────────

export function SettingsPage() {
  const { saved, flash } = useSavedNote();
  const vscode = useVscodePath();
  // 68px: below the 48px page bar, plus the page's top padding.
  return (
    <SettingsLayout top={68} menu={<SettingsMenu sections={SECTIONS} saved={saved} />}>
      <Card id="claude" title="Claude Code" hint="For every project.">
        <WhereClaudeOpens flash={flash} vscode={vscode} />
        <PromptTemplate flash={flash} />
        <ClaudeSkill flash={flash} />
      </Card>
      <Editor vscode={vscode} />
      <Shortcuts />
      <About />
    </SettingsLayout>
  );
}
