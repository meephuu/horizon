import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { cleanTitle } from "@/lib/roadmap";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Fields = { title: string; status: "active" | "planned"; due?: string };

/** "+ Milestone": name, Active or Planned, optional due date. A new active milestone starts today. */
export function AddMilestoneDialog({
  open,
  onOpenChange,
  hasActive,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasActive: boolean;
  onAdd: (fields: Fields) => void;
}) {
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<Fields["status"]>("planned");
  const [due, setDue] = useState("");

  useEffect(() => {
    if (open) {
      setTitle("");
      setStatus(hasActive ? "planned" : "active");
      setDue("");
    }
  }, [open, hasActive]);

  const clean = cleanTitle(title);
  const input = "mt-1 h-8 w-full rounded-sm border border-border bg-background px-2.5 text-sm outline-none focus:border-border-strong";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>New milestone</DialogTitle>
        <DialogDescription>Added at the end of roadmap.md.</DialogDescription>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!clean) return;
            onAdd({ title: clean, status, due: due || undefined });
            onOpenChange(false);
          }}
        >
          <label className="block text-2xs text-subtle">
            Name
            <input autoFocus className={input} value={title} placeholder="v0.2 — Polish" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div>
            <span className="text-2xs text-subtle">Status</span>
            <div className="mt-1 flex rounded-sm border border-border p-0.5 text-xs" role="radiogroup" aria-label="Status">
              {(["active", "planned"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={status === s}
                  className={cn(
                    "flex-1 rounded-xs px-2 py-1",
                    status === s ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                  onClick={() => setStatus(s)}
                >
                  {s === "active" ? "Active (starts today)" : "Planned"}
                </button>
              ))}
            </div>
          </div>
          <div className="block text-2xs text-subtle">
            <span>Due date (optional)</span>
            <DatePicker
              label="Due date"
              value={due || undefined}
              placeholder="No due date"
              onChange={(v) => setDue(v ?? "")}
              className="mt-1 h-8 w-full justify-start rounded-sm border border-border bg-background px-2.5 hover:bg-background hover:border-border-strong data-[state=open]:bg-background data-[state=open]:border-border-strong"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!clean}>
              Add milestone
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
