import { describe, expect, it } from "vitest";
import { addTask, findTask, updateTask } from "@/lib/roadmap";
import { loadProject, type Project, type ProjectFiles } from "./model";
import { emptyHistory, historyFor, redo, saveEdit, undo, type History, type SaveResult, type WriteFn } from "./save";
import { claudePrompt } from "./prompt";

const ROADMAP = `# Roadmap

## v0.1 {#m1 status:active}

- [ ] First {#t1}
- [ ] Added by Claude
`;

/** A fake roadmap.md on disk that behaves like write_roadmap in files.rs. */
function fakeDisk(initial: string) {
  const disk = { text: initial, writes: 0 };
  const write: WriteFn = async (_path, text, expected) => {
    if (disk.text !== expected) return { kind: "changed", files: files(disk.text) };
    disk.text = text;
    disk.writes++;
    return { kind: "saved", modified: 2000 + disk.writes };
  };
  return { disk, write };
}

const files = (roadmap: string): ProjectFiles => ({
  folderExists: true,
  projectJson: JSON.stringify({ name: "Test" }),
  roadmap,
  roadmapModified: 1000,
});

const project = (roadmap = ROADMAP): Project => loadProject("D:/p/test", files(roadmap));

function saved(r: SaveResult): { project: Project; history: History } {
  if (r.kind !== "saved") throw new Error(`expected saved, got ${r.kind}`);
  return r;
}

const done = (id: string) => (r: Parameters<typeof updateTask>[0]) => updateTask(r, id, { status: "done" });

describe("saveEdit", () => {
  it("writes only the changed line and assigns missing IDs", async () => {
    const { disk, write } = fakeDisk(ROADMAP);
    const r = saved(await saveEdit(project(), undefined, done("t1"), write));
    expect(disk.text).toBe(ROADMAP.replace("- [ ] First {#t1}", "- [x] First {#t1}").replace("Added by Claude", "Added by Claude {#t2}"));
    expect(r.project.roadmapText).toBe(disk.text);
    expect(r.project.roadmapModified).toBe(2001);
    expect(findTask(r.project.roadmap!, "t2")?.task.title).toBe("Added by Claude");
    expect(r.history.past).toEqual([ROADMAP]);
  });

  it("reloads instead of overwriting when the file changed on disk", async () => {
    const { disk, write } = fakeDisk(ROADMAP);
    const stale = project();
    disk.text = ROADMAP + "- [ ] Claude added this too\n";
    const history: History = { past: ["older"], future: [], base: ROADMAP };
    const r = await saveEdit(stale, history, done("t1"), write);
    expect(r.kind).toBe("reloaded");
    if (r.kind !== "reloaded") return;
    expect(disk.writes).toBe(0);
    expect(r.project.roadmapText).toBe(disk.text);
    expect(r.history).toEqual(emptyHistory(disk.text));
  });

  it("never writes a read-only roadmap", async () => {
    const broken = ROADMAP.replace("{#m1 status:active}", "{#m1 status:soon}");
    const { disk, write } = fakeDisk(broken);
    expect((await saveEdit(project(broken), undefined, done("t1"), write)).kind).toBe("read-only");
    expect((await undo(project(broken), { past: [ROADMAP], future: [], base: broken }, write)).kind).toBe("read-only");
    expect(disk.writes).toBe(0);
  });

  it("does nothing when the edit changes nothing", async () => {
    const text = ROADMAP.replace("Added by Claude", "Added by Claude {#t2}");
    const { disk, write } = fakeDisk(text);
    expect((await saveEdit(project(text), undefined, (r) => r, write)).kind).toBe("unchanged");
    expect(disk.writes).toBe(0);
  });

  it("lets an error from the edit through without writing", async () => {
    const { disk, write } = fakeDisk(ROADMAP);
    await expect(saveEdit(project(), undefined, done("t99"), write)).rejects.toThrow("No task #t99");
    expect(disk.writes).toBe(0);
  });

  it("can save without making an undo step", async () => {
    const { write } = fakeDisk(ROADMAP);
    const r = saved(await saveEdit(project(), { past: ["older"], future: ["newer"], base: ROADMAP }, (x) => x, write, { record: false }));
    // Only the missing ID was added; the old steps are kept.
    expect(r.history.past).toEqual(["older"]);
  });

  it("merges saves with the same key into one undo step", async () => {
    const { disk, write } = fakeDisk(ROADMAP);
    let p = project();
    let h: History | undefined;
    for (const title of ["F", "Fi", "Fix"]) {
      ({ project: p, history: h } = saved(await saveEdit(p, h, (r) => updateTask(r, "t1", { title }), write, { key: "title:t1:1" })));
    }
    expect(h!.past).toEqual([ROADMAP]);
    ({ project: p, history: h } = saved(await undo(p, h, write)));
    expect(disk.text).toBe(ROADMAP);
  });
});

describe("undo and redo", () => {
  it("steps back and forward through saved texts", async () => {
    const { disk, write } = fakeDisk(ROADMAP);
    let { project: p, history: h } = saved(await saveEdit(project(), undefined, done("t1"), write));
    const afterFirst = disk.text;
    ({ project: p, history: h } = saved(await saveEdit(p, h, (r) => addTask(r, "m1", { title: "Third" }).roadmap, write)));
    const afterSecond = disk.text;

    ({ project: p, history: h } = saved(await undo(p, h, write)));
    expect(disk.text).toBe(afterFirst);
    ({ project: p, history: h } = saved(await undo(p, h, write)));
    expect(disk.text).toBe(ROADMAP);
    expect(p.roadmapText).toBe(ROADMAP);
    expect((await undo(p, h, write)).kind).toBe("empty");

    ({ project: p, history: h } = saved(await redo(p, h, write)));
    expect(disk.text).toBe(afterFirst);
    ({ project: p, history: h } = saved(await redo(p, h, write)));
    expect(disk.text).toBe(afterSecond);
    expect((await redo(p, h, write)).kind).toBe("empty");
  });

  it("a new edit after undo clears redo", async () => {
    const { write } = fakeDisk(ROADMAP);
    let { project: p, history: h } = saved(await saveEdit(project(), undefined, done("t1"), write));
    ({ project: p, history: h } = saved(await undo(p, h, write)));
    expect(h.future).toHaveLength(1);
    ({ history: h } = saved(await saveEdit(p, h, (r) => updateTask(r, "t1", { priority: "high" }), write)));
    expect(h.future).toEqual([]);
  });

  it("undo reloads instead when the file changed on disk", async () => {
    const { disk, write } = fakeDisk(ROADMAP);
    const { project: p, history: h } = saved(await saveEdit(project(), undefined, done("t1"), write));
    disk.text = "# Edited by hand\n";
    const r = await undo(p, h, write);
    expect(r.kind).toBe("reloaded");
    expect(disk.text).toBe("# Edited by hand\n");
  });

  it("history from before a reload is dropped", () => {
    const h: History = { past: ["a"], future: [], base: "old text" };
    expect(historyFor(h, "old text")).toBe(h);
    expect(historyFor(h, "new text")).toEqual(emptyHistory("new text"));
  });
});

describe("claudePrompt", () => {
  it("is one line with the task's ID and title", () => {
    expect(claudePrompt({ id: "t1", title: "Set up\n Tauri's project" })).toBe(
      "Work on task #t1 'Set up Tauri’s project' from .horizon/roadmap.md. Read the task and its subtasks first, mark it in progress, and update subtasks as you finish them.",
    );
  });
});
