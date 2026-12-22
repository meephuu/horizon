// Horizon's Claude skill (docs/SPEC.md → 4.5): a personal skill at `~/.claude/skills/horizon/SKILL.md` that teaches
// every Claude session what `.horizon/` holds and how to edit roadmap.md. The text ships with the app (skill/SKILL.md);
// a last line says which version Horizon wrote and a hash of it, so a copy you changed by hand is never overwritten.
import bundled from "./skill/SKILL.md?raw";

/** Raise this when a release changes skill/SKILL.md, so an older Horizon leaves the newer copy alone. */
export const SKILL_VERSION = 1;

const lf = (text: string) => text.replace(/\r\n/g, "\n");
const MARK = /\n<!-- Installed by Horizon · skill v(\d+) · ([0-9a-f]{8}) -->\s*$/;

/** FNV-1a, 32 bits: enough to tell whether the text was changed. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** SKILL.md as Horizon writes it: the text, then the line that says so. */
export function skillFile(text = bundled, version = SKILL_VERSION): string {
  const body = lf(text).trimEnd() + "\n";
  return `${body}\n<!-- Installed by Horizon · skill v${version} · ${hash(body)} -->\n`;
}

/**
 * What's installed now:
 * - `missing`: nothing there.
 * - `current`: this Horizon's version (or a newer Horizon's), as it was written.
 * - `outdated`: an older Horizon's (or this version with other text), not edited since: safe to update.
 * - `changed`: Horizon's, but edited since.
 * - `other`: a skill named horizon that Horizon didn't write.
 */
export type SkillState = "missing" | "current" | "outdated" | "changed" | "other";

export function skillState(installed: string | null): SkillState {
  if (installed === null) return "missing";
  const text = lf(installed);
  const mark = MARK.exec(text);
  if (!mark) return "other";
  if (hash(text.slice(0, mark.index)) !== mark[2]) return "changed";
  const version = Number(mark[1]);
  if (version > SKILL_VERSION) return "current";
  // The text decides, not only the number: a forgotten SKILL_VERSION must not keep old text around as "up to date".
  return text.trimEnd() === skillFile().trimEnd() ? "current" : "outdated";
}
