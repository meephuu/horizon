// Project → Notes (docs/SPEC.md → 5.9): write a note at the top, read the earlier ones below, newest first.
// Notes are plain text in `.horizon/notes.md`; Claude can read them for context and add its own.
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, NotebookPen, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shortDate, todayISO } from "@/lib/dates";
import * as api from "@/lib/projects/api";
import type { Project } from "@/lib/projects/model";
import { addNote, deleteNote, editNote, parseNotes, type Note } from "@/lib/projects/notes";
import { useNotes, type NoteDraft, type NoteEdit } from "@/store/notes";
import { ConfirmDialog } from "./parts";

const field = "w-full bg-transparent text-foreground outline-none placeholder:text-subtle";
const dateText = (iso: string, today: string) => (iso.slice(0, 4) === today.slice(0, 4) ? shortDate(iso) : `${shortDate(iso)}, ${iso.slice(0, 4)}`);

/** Title and text. Ctrl+Enter saves, Esc cancels an edit. */
function NoteForm({
  value,
  onChange,
  onSubmit,
  onCancel,
  submitLabel,
  autoFocus,
  busy,
}: {
  value: NoteDraft;
  onChange: (v: NoteDraft) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  submitLabel: string;
  autoFocus?: boolean;
  busy: boolean;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const empty = !value.title.trim() && !value.body.trim();
  // Grows with the text, so a long note is never edited through a small window.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value.body]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!empty && !busy) onSubmit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          if (!empty && !busy) onSubmit();
        }
        if (e.key === "Escape" && onCancel) {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <input
        aria-label="Note title"
        className={`${field} text-sm font-semibold`}
        placeholder="Title (optional)"
        value={value.title}
        onChange={(e) => onChange({ ...value, title: e.target.value })}
      />
      <textarea
        ref={box}
        autoFocus={autoFocus}
        aria-label="Note text"
        className={`${field} mt-2 block min-h-[60px] resize-none text-sm leading-5`}
        placeholder="A decision and why, an idea, something Claude should know"
        value={value.body}
        onChange={(e) => onChange({ ...value, body: e.target.value })}
      />
      <div className="mt-3 flex items-center justify-end gap-2">
        <span className="mr-auto flex items-center gap-1 text-2xs text-subtle">
          <span className="kbd">Ctrl</span>
          <span className="kbd">Enter</span>
        </span>
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={empty || busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** Tells notes apart by what they say; the number is for exact copies. */
function noteKeys(notes: Note[]): string[] {
  const seen = new Map<string, number>();
  return notes.map((n) => {
    const text = JSON.stringify([n.date, n.title, n.body]);
    const copy = seen.get(text) ?? 0;
    seen.set(text, copy + 1);
    return `${copy}${text}`;
  });
}

/** A note being edited. `gone`: it was changed or removed outside Horizon meanwhile, so what you typed can only be added. */
function NoteEditor({ path, id, edit, gone }: { path: string; id: string; edit: NoteEdit; gone?: boolean }) {
  const { save, setEdit } = useNotes.getState();
  const [busy, setBusy] = useState(false);
  const { note, draft } = edit;
  return (
    <li className="card border-border-strong p-4">
      {gone && (
        <p role="status" className="mb-3 text-xs text-gold">
          This note was changed outside Horizon while you were editing it. Your text is still here; you can add it as a new note.
        </p>
      )}
      <NoteForm
        autoFocus={!gone}
        value={draft}
        onChange={(d) => setEdit(path, id, { note, draft: d })}
        busy={busy}
        submitLabel={gone ? "Add as new note" : "Save"}
        onCancel={() => setEdit(path, id, null)}
        onSubmit={async () => {
          setBusy(true);
          // On a problem the form stays, so nothing you typed is lost.
          const ok = await save(path, (text) =>
            gone ? addNote(text, { date: todayISO(), ...draft }) : editNote(text ?? "", note, { date: note.date, ...draft }),
          );
          setBusy(false);
          if (ok) setEdit(path, id, null);
        }}
      />
    </li>
  );
}

function NoteCard({ path, id, note, today }: { path: string; id: string; note: Note; today: string }) {
  const { save, setEdit } = useNotes.getState();
  const [confirm, setConfirm] = useState(false);

  return (
    <li className="card group p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-2xs text-subtle">{dateText(note.date, today)}</p>
          {note.title && <h3 className="mt-1 text-sm font-semibold break-words">{note.title}</h3>}
        </div>
        <div className="-mt-1 -mr-1 flex flex-none opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <Button size="icon-sm" variant="ghost" aria-label="Edit note" title="Edit" onClick={() => setEdit(path, id, { note, draft: { title: note.title, body: note.body } })}>
            <Pencil strokeWidth={1.75} />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Delete note" title="Delete" onClick={() => setConfirm(true)}>
            <Trash2 strokeWidth={1.75} />
          </Button>
        </div>
      </div>
      {note.body && <p className="mt-1.5 text-sm leading-5 break-words whitespace-pre-wrap text-muted-foreground">{note.body}</p>}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this note?"
        description={`“${note.title || note.body.slice(0, 60)}” is taken out of notes.md. This can't be undone in Horizon.`}
        confirmLabel="Delete note"
        onConfirm={() => save(path, (text) => deleteNote(text ?? "", note))}
      />
    </li>
  );
}

export function NotesTab({ project }: { project: Project }) {
  const path = project.path;
  const missing = project.problem?.kind === "missing-folder";
  const text = useNotes((s) => s.texts[path]);
  const error = useNotes((s) => s.errors[path]);
  const draft = useNotes((s) => s.drafts[path]) ?? { title: "", body: "" };
  const edits = useNotes((s) => s.edits[path]) ?? {};
  const { load, save, setDraft } = useNotes.getState();
  const [busy, setBusy] = useState(false);
  const today = todayISO();

  useEffect(() => {
    if (missing) return;
    load(path);
    // Claude, or your editor, wrote to the file.
    const stop = api.onProjectNotesChanged((p) => p === path && load(path));
    return () => {
      stop.then((fn) => fn());
    };
  }, [path, missing, load]);

  if (missing) {
    return (
      <div className="max-w-[868px] px-6 pt-4">
        <p className="card p-4 text-xs text-muted-foreground">Not available while the folder is missing. Relink it in Settings.</p>
      </div>
    );
  }

  const notes = parseNotes(text ?? null);
  const keys = noteKeys(notes);
  // Only once the file is read: before that no note is there yet.
  const gone = text === undefined ? [] : Object.keys(edits).filter((k) => !keys.includes(k));
  return (
    <div className="max-w-[868px] px-6 pt-4 pb-10">
      {error && (
        <p role="alert" className="mb-3 flex gap-2 rounded-sm border border-crimson/60 bg-crimson/10 px-3 py-2 text-xs leading-5">
          <AlertTriangle className="mt-0.5 size-3.5 flex-none text-ember" strokeWidth={1.75} />
          {error}
        </p>
      )}
      <section className="card p-4" aria-label="New note">
        <NoteForm
          value={draft}
          onChange={(d) => setDraft(path, d)}
          busy={busy}
          submitLabel="Add note"
          onSubmit={async () => {
            setBusy(true);
            const ok = await save(path, (now) => addNote(now, { date: todayISO(), ...draft }));
            setBusy(false);
            if (ok) setDraft(path, undefined);
          }}
        />
      </section>
      {notes.length + gone.length > 0 ? (
        <ul className="mt-3 space-y-3">
          {gone.map((k) => (
            <NoteEditor key={k} path={path} id={k} edit={edits[k]} gone />
          ))}
          {notes.map((n, i) =>
            edits[keys[i]] ? (
              <NoteEditor key={keys[i]} path={path} id={keys[i]} edit={edits[keys[i]]} />
            ) : (
              <NoteCard key={keys[i]} path={path} id={keys[i]} note={n} today={today} />
            ),
          )}
        </ul>
      ) : (
        text !== undefined && (
          <div className="mt-3 flex flex-col items-center gap-2 py-10 text-center">
            <span className="grid size-8 place-items-center rounded-md border border-border-strong bg-muted text-muted-foreground">
              <NotebookPen className="size-4" strokeWidth={1.75} />
            </span>
            <p className="max-w-[340px] text-xs text-subtle">
              No notes yet. They're saved in <span className="font-mono">.horizon/notes.md</span>, where Claude can read them too.
            </p>
          </div>
        )
      )}
    </div>
  );
}
