import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Priority, TaskStatus } from "@/lib/roadmap";

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "Todo",
  in_progress: "In progress",
  done: "Done",
  cancelled: "Cancelled",
};

export const PRIORITY_LABEL: Record<Priority, string> = { high: "High", medium: "Medium", low: "Low" };
export const PRIORITY_CLASS: Record<Priority, string> = { high: "text-ember", medium: "text-muted-foreground", low: "text-subtle" };

const ST_CLASS: Record<TaskStatus, string> = { todo: "st", in_progress: "st prog", done: "st done", cancelled: "st cancel" };

export function StatusDot({ status, className }: { status: TaskStatus; className?: string }) {
  return <span className={cn(ST_CLASS[status], className)} aria-hidden />;
}

/** Click: done ↔ todo. Shift+click: in progress ↔ todo. */
export function nextStatus(current: TaskStatus, shift: boolean): TaskStatus {
  if (shift) return current === "in_progress" ? "todo" : "in_progress";
  return current === "done" ? "todo" : "done";
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("chip", className)}>{children}</span>;
}

/**
 * A text field that saves when you leave it or press Enter (typed text never saves half-way).
 * While it isn't focused it follows `value`, so a reload shows the new text.
 * `multiline`: Enter adds a line; `onIdle` also saves after ~1 s without typing.
 */
export function EditableText({
  value,
  onCommit,
  onIdle,
  multiline = false,
  allowEmpty = false,
  disabled,
  placeholder,
  className,
  label,
  autoFocus,
  onBlurred,
}: {
  value: string;
  /** `session` changes each time the field gets focus, so one visit can be one undo step. */
  onCommit: (text: string, session: number) => void;
  /** Called with the draft after 1 s of no typing. `session` changes on each focus (for one undo step per visit). */
  onIdle?: (text: string, session: number) => void;
  multiline?: boolean;
  /** An empty single-line field normally goes back to the old text. */
  allowEmpty?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  label: string;
  autoFocus?: boolean;
  /** Called after leaving the field (and saving). */
  onBlurred?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const session = useRef(0);
  const idle = useRef<number | undefined>(undefined);
  const committed = useRef(value);

  useEffect(() => {
    committed.current = value;
    if (!focused.current) setDraft(value);
  }, [value]);
  useEffect(() => () => window.clearTimeout(idle.current), []);
  // Focus one frame later: when opened from a menu (Rename), the closing menu would take focus back.
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!autoFocus) return;
    const id = requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.select();
    });
    return () => cancelAnimationFrame(id);
  }, [autoFocus]);

  const commit = (text: string) => {
    window.clearTimeout(idle.current);
    if (!allowEmpty && !multiline && text.trim() === "") {
      setDraft(committed.current);
      return;
    }
    if (text !== committed.current) {
      committed.current = text;
      onCommit(text, session.current);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !multiline && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  return (
    <textarea
      aria-label={label}
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      rows={1}
      spellCheck={multiline}
      className={cn(
        "w-full resize-none bg-transparent outline-none [field-sizing:content] placeholder:text-subtle disabled:cursor-default",
        className,
      )}
      onFocus={() => {
        focused.current = true;
        session.current++;
      }}
      ref={field}
      onBlur={() => {
        focused.current = false;
        commit(draft);
        onBlurred?.();
      }}
      onKeyDown={onKeyDown}
      onChange={(e) => {
        const text = multiline ? e.target.value : e.target.value.replace(/\r?\n/g, " ");
        setDraft(text);
        if (onIdle) {
          window.clearTimeout(idle.current);
          const s = session.current;
          idle.current = window.setTimeout(() => {
            if (text !== committed.current) {
              committed.current = text;
              onIdle(text, s);
            }
          }, 1000);
        }
      }}
    />
  );
}

/**
 * "Add task…" / "Add subtask": a button that turns into a field. Enter adds and keeps the field
 * open for the next one; Esc closes it; leaving it with text adds that text.
 */
export function InlineAdd({
  label,
  onAdd,
  className,
  inputClassName,
  focusSignal,
  icon = <Plus className="size-3.5 flex-none" strokeWidth={1.75} />,
}: {
  label: string;
  onAdd: (title: string) => void;
  className?: string;
  inputClassName?: string;
  /** Changing this number opens and focuses the field (the toolbar's "+ Task"). */
  focusSignal?: number;
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusSignal) setOpen(true);
  }, [focusSignal]);
  useEffect(() => {
    if (open) {
      input.current?.focus();
      input.current?.scrollIntoView({ block: "nearest" });
    }
  }, [open, focusSignal]);

  const add = () => {
    const title = text.replace(/\s+/g, " ").trim();
    if (title) onAdd(title);
    setText("");
  };

  if (!open) {
    return (
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {icon}
        {label}
      </button>
    );
  }
  return (
    <div className={cn(className, inputClassName)}>
      {icon}
      <input
        ref={input}
        value={text}
        aria-label={label}
        placeholder={`${label.replace(/…$/, "")} · Enter to add, Esc to close`}
        className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-subtle"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            add();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setText("");
            setOpen(false);
          }
        }}
        onBlur={() => {
          add();
          // Close one tick later: removing the focused field while focus is moving makes the
          // drawer's focus trap pull focus back to itself, and the click lands nowhere.
          window.setTimeout(() => setOpen(false), 0);
        }}
      />
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(380px,calc(100vw-32px))]">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="mt-1.5 text-xs leading-5 text-muted-foreground">{description}</DialogDescription>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            autoFocus
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
