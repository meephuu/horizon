// The Task drawer's History: this task's events from log.jsonl, newest first (design/project-roadmap.html).
import { useMemo, useState } from "react";
import { Terminal, User } from "lucide-react";
import { shortAgo } from "@/lib/dates";
import { taskHistory } from "@/lib/projects/activity";
import type { Task } from "@/lib/roadmap";
import { useActivity } from "@/store/activity";

const SHOWN = 5;

export function TaskHistory({ path, task }: { path: string; task: Task }) {
  const events = useActivity((s) => s.logs[path]);
  const [all, setAll] = useState(false);
  const items = useMemo(() => (events ? taskHistory(events, { id: task.id, title: task.title }) : []), [events, task.id, task.title]);
  const now = Date.now();
  if (!events) return null;
  const shown = all ? items : items.slice(0, SHOWN);

  return (
    <section className="mt-5">
      <h3 className="text-xs font-semibold">History</h3>
      {items.length === 0 ? (
        <p className="mt-2 text-2xs text-subtle">No changes logged for this task yet.</p>
      ) : (
        <ul className="mt-2 space-y-2.5 text-xs">
          {shown.map((h, i) => {
            const claude = h.source === "claude";
            const Icon = claude ? Terminal : User;
            return (
              <li key={`${h.t}-${i}`} className="flex gap-2.5">
                <Icon className={claude ? "mt-0.5 size-3.5 flex-none text-ember" : "mt-0.5 size-3.5 flex-none text-muted-foreground"} strokeWidth={1.75} />
                <span className="min-w-0 flex-1 text-muted-foreground">
                  <span className={claude ? "text-ember" : undefined}>{claude ? "Claude" : "You"}</span> {h.text}
                  {h.detail && <span className="text-foreground"> {h.detail}</span>}
                </span>
                <span className="flex-none text-2xs text-subtle" title={new Date(h.t).toLocaleString()}>
                  {shortAgo(h.t, now)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > SHOWN && (
        <button type="button" className="mt-2 rounded-xs text-2xs text-subtle hover:text-foreground" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}
