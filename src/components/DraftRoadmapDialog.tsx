// Draft a roadmap with Claude (docs/SPEC.md → 4.6): copies a prompt that asks Claude to read the project (and your
// idea, if you give one) and propose milestones, then opens Claude. Horizon never types the prompt in itself.
import { useEffect, useState } from "react";
import { create } from "zustand";
import { Check, Copy, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CLAUDE_APP_MENU_LABEL } from "@/lib/projects/model";
import { draftRoadmapPrompt } from "@/lib/projects/prompt";
import { openClaude, useClaudeApp } from "@/store/claude";
import { useProjects } from "@/store/projects";

/** The project the dialog is open for. */
export const useDraftRoadmap = create<{ path: string | null; open: (path: string) => void; close: () => void }>((set) => ({
  path: null,
  open: (path) => set({ path }),
  close: () => set({ path: null }),
}));

type Step = { kind: "edit" } | { kind: "copied"; opened: boolean } | { kind: "error"; text: string };

export function DraftRoadmapDialog() {
  const path = useDraftRoadmap((s) => s.path);
  const close = useDraftRoadmap((s) => s.close);
  const project = useProjects((s) => s.projects.find((p) => p.path === path));
  const app = CLAUDE_APP_MENU_LABEL[useClaudeApp()];
  const [idea, setIdea] = useState("");
  const [step, setStep] = useState<Step>({ kind: "edit" });

  useEffect(() => {
    if (path) {
      setIdea("");
      setStep({ kind: "edit" });
    }
  }, [path]);

  const prompt = draftRoadmapPrompt(idea);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setStep({ kind: "copied", opened: false });
    } catch {
      setStep({ kind: "error", text: "Couldn't copy the prompt." });
    }
  };
  const start = async () => {
    if (!project) return;
    const error = await openClaude(project.path, prompt);
    setStep(error ? { kind: "error", text: error } : { kind: "copied", opened: true });
  };

  return (
    <Dialog open={path !== null && project !== undefined} onOpenChange={(open) => !open && close()}>
      <DialogContent className="w-[min(520px,calc(100vw-32px))]">
        <DialogTitle className="pr-8">Draft a roadmap for {project?.meta.name}</DialogTitle>
        <DialogDescription>Claude reads the project, suggests milestones, and waits for your answer before it writes anything.</DialogDescription>
        <label className="mt-4 block text-2xs text-subtle">
          Your idea (optional)
          <textarea
            autoFocus
            value={idea}
            rows={4}
            placeholder="What you want to build, what comes first, what can wait"
            className="mt-1 block w-full resize-y rounded-sm border border-border bg-background px-2.5 py-2 text-sm text-foreground outline-none placeholder:text-subtle focus:border-border-strong"
            onChange={(e) => {
              setIdea(e.target.value);
              setStep({ kind: "edit" });
            }}
          />
        </label>
        <div className="mt-3 overflow-hidden rounded-sm border border-border bg-background">
          <p className="border-b border-border px-3 py-1.5 text-2xs text-subtle">The prompt</p>
          <p className="max-h-56 overflow-y-auto px-3 py-2.5 font-mono text-2xs leading-[17px] break-words text-muted-foreground">{prompt}</p>
        </div>
        <p role="status" className="mt-3 min-h-4 text-2xs text-muted-foreground">
          {step.kind === "copied" && (
            <span className="flex items-center gap-1.5">
              <Check className="size-3 text-foreground" strokeWidth={2} />
              {step.opened ? "Prompt copied. Paste it into Claude with Ctrl+V." : "Prompt copied."}
            </span>
          )}
          {step.kind === "error" && <span className="text-ember">{step.text}</span>}
        </p>
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            {step.kind === "copied" ? "Close" : "Cancel"}
          </Button>
          <Button onClick={copy}>
            <Copy strokeWidth={1.75} />
            Copy prompt
          </Button>
          <Button variant="sunset" title={`Copies the prompt and opens Claude in ${app}`} onClick={start}>
            <Terminal strokeWidth={1.75} />
            Copy and open Claude
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
