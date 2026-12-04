import { isReadOnly, type Roadmap, type Source, type TaskBodyItem } from "./types";
import { descSig, formatMilestone, formatSubtask, formatTask, milestoneSig, subtaskSig, taskSig } from "./syntax";

export class RoadmapReadOnlyError extends Error {
  constructor() {
    super("This roadmap has errors, so Horizon won't write it. Fix the file first.");
    this.name = "RoadmapReadOnlyError";
  }
}

type OutLine = { text: string; line?: number };

/** Unchanged nodes give back their original line; changed or new ones are regenerated. */
function emit(src: Source | undefined, sig: string, regenerate: () => string): OutLine {
  return src && src.sig === sig ? { text: src.raw, line: src.line } : { text: regenerate(), line: src?.line };
}

/**
 * Writes a roadmap back to Markdown. `serializeRoadmap(parseRoadmap(text)) === text` for any input.
 * Throws `RoadmapReadOnlyError` if the roadmap was parsed with errors, so a file Horizon couldn't
 * read is never overwritten.
 */
export function serializeRoadmap(roadmap: Roadmap): string {
  if (isReadOnly(roadmap)) throw new RoadmapReadOnlyError();

  const out: OutLine[] = [];
  const bodyLine = (item: TaskBodyItem, childIndent: string): OutLine => {
    switch (item.kind) {
      case "raw":
        return { text: item.text, line: item.line };
      case "desc":
        return emit(item.src, descSig(item.text), () => (item.text === "" ? "" : childIndent + item.text));
      case "subtask":
        return emit(item.src, subtaskSig(item), () => formatSubtask(item));
    }
  };

  for (const r of roadmap.preamble) out.push({ text: r.text, line: r.line });
  for (const m of roadmap.milestones) {
    out.push(emit(m.src, milestoneSig(m), () => formatMilestone(m)));
    for (const item of m.items) {
      if (item.kind === "raw") {
        out.push({ text: item.text, line: item.line });
        continue;
      }
      out.push(emit(item.src, taskSig(item), () => formatTask(item)));
      for (const b of item.body) out.push(bodyLine(b, item.childIndent));
    }
  }

  const { eol, lineEols } = roadmap;
  const ending = (o: OutLine) => (lineEols && o.line !== undefined && lineEols[o.line - 1]) || eol;
  let text = "";
  out.forEach((o, i) => {
    text += o.text;
    if (i < out.length - 1 || roadmap.finalNewline) text += ending(o);
  });
  return (roadmap.bom ? "﻿" : "") + text;
}
