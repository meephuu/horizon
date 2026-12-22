// Each project's `.horizon/notes.md` (docs/SPEC.md → 5.9). Read when its Notes tab opens and again when the file
// changes. Every save reads the file first and changes only its own note, so Claude's notes are never overwritten.
import { create } from "zustand";
import * as api from "@/lib/projects/api";
import type { Note } from "@/lib/projects/notes";

export interface NoteDraft {
  title: string;
  body: string;
}

/** A note being edited: as it was when you started, and what you've typed. */
export interface NoteEdit {
  note: Note;
  draft: NoteDraft;
}

type NotesState = {
  /** notes.md per project: `null` when there's no file, missing until read. */
  texts: Record<string, string | null | undefined>;
  errors: Record<string, string | undefined>;
  /** What you've typed but not added yet, kept while you look at another tab. */
  drafts: Record<string, NoteDraft | undefined>;
  setDraft: (path: string, draft: NoteDraft | undefined) => void;
  /** Notes being edited, by project and the note's key. Kept here, not in the card: the card goes away when Claude changes that note. */
  edits: Record<string, Record<string, NoteEdit> | undefined>;
  setEdit: (path: string, key: string, edit: NoteEdit | null) => void;
  load: (path: string) => Promise<void>;
  /** Saves `change(what's in the file now)`. Resolves to whether it was saved; a problem shows in `errors`. */
  save: (path: string, change: (text: string | null) => string) => Promise<boolean>;
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** One read or write at a time per project. */
const queues = new Map<string, Promise<unknown>>();

export const useNotes = create<NotesState>((set) => {
  const setText = (path: string, text: string | null, error?: string) =>
    set((s) => ({ texts: { ...s.texts, [path]: text }, errors: { ...s.errors, [path]: error } }));
  const setError = (path: string, error: string) => set((s) => ({ errors: { ...s.errors, [path]: error } }));
  const queue = <T>(path: string, job: () => Promise<T>): Promise<T> => {
    const next = (queues.get(path) ?? Promise.resolve()).then(job);
    queues.set(path, next.catch(() => undefined));
    return next;
  };

  return {
    texts: {},
    errors: {},
    drafts: {},
    setDraft: (path, draft) => set((s) => ({ drafts: { ...s.drafts, [path]: draft } })),
    edits: {},
    setEdit: (path, key, edit) =>
      set((s) => {
        const { [key]: _, ...rest } = s.edits[path] ?? {};
        return { edits: { ...s.edits, [path]: edit ? { ...rest, [key]: edit } : rest } };
      }),
    load: (path) =>
      queue(path, async () => {
        try {
          const text = await api.readNotes(path);
          // Keep a save's error on screen: the reload it caused isn't the answer to it.
          set((s) => ({ texts: { ...s.texts, [path]: text } }));
        } catch (e) {
          setError(path, `Couldn't read .horizon/notes.md: ${message(e)}`);
        }
      }),
    save: (path, change) =>
      queue(path, async () => {
        let now: string | null = null;
        try {
          now = await api.readNotes(path);
          const text = change(now);
          await api.writeNotes(path, text, now);
          setText(path, text);
          return true;
        } catch (e) {
          if (now !== null) setText(path, now, message(e));
          else setError(path, message(e));
          return false;
        }
      }),
  };
});
