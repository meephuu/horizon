// Horizon's Claude Code hooks in a project's `.claude/settings.local.json` (docs/SPEC.md → 4.3).
// Each hook runs `"<horizon.exe>" hook`, which appends to `.horizon/log.jsonl`. Only Horizon's own
// entries are ever added or removed; the user's hooks and every other setting stay as they were.

/** The hook events Horizon logs, and the tool matcher for each (PostToolUse only fires for these tools). */
export const HOOK_EVENTS: { event: string; matcher?: string }[] = [
  { event: "SessionStart" },
  { event: "PostToolUse", matcher: "Edit|Write|MultiEdit" },
  { event: "SessionEnd" },
];

/** The command a hook runs. Quoted, with forward slashes: Claude Code runs hooks through Git Bash on Windows. */
export const hookCommand = (exe: string) => `"${exe.replace(/\\/g, "/")}" hook`;

/** A command Horizon wrote, whichever horizon.exe it points to (it moves between dev builds and installs). */
export const isHorizonCommand = (command: unknown) =>
  typeof command === "string" && /(^|[\\/"])horizon(\.exe)?"?\s+hook\s*$/i.test(command.trim());

/** What settings.local.json should contain: `text: null` means no file. Errors when the file can't be read safely. */
export type HooksResult = { ok: true; text: string | null } | { ok: false; error: string };

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** Removes Horizon's commands from one event's list of hook groups. Groups left empty by that are dropped. */
function withoutHorizon(groups: unknown[]): unknown[] {
  return groups.flatMap((group) => {
    if (!isObject(group) || !Array.isArray(group.hooks)) return [group];
    const hooks = group.hooks.filter((h) => !(isObject(h) && isHorizonCommand(h.command)));
    if (hooks.length === group.hooks.length) return [group];
    return hooks.length === 0 ? [] : [{ ...group, hooks }];
  });
}

/** True when the event already has exactly one Horizon command, it's `command`, and its group has the right matcher. */
function isCurrent(groups: unknown[], command: string, matcher: string | undefined): boolean {
  const found = groups.flatMap((g) =>
    isObject(g) && Array.isArray(g.hooks) ? g.hooks.filter((h) => isObject(h) && isHorizonCommand(h.command)).map((h) => ({ g, h: h as Json })) : [],
  );
  return found.length === 1 && found[0].h.command === command && (found[0].g.matcher ?? undefined) === matcher;
}

/**
 * settings.local.json with Horizon's hooks pointing at `exe` (`exe` set), or with them taken out (`exe: null`).
 * Hooks pointing at an old horizon.exe are replaced, so this also fixes the path after Horizon moved.
 * Returns the text unchanged when nothing needs to change.
 */
export function withHooks(text: string | null, exe: string | null): HooksResult {
  let settings: Json = {};
  if (text !== null && text.trim() !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, error: ".claude/settings.local.json isn't valid JSON. Fix it by hand, then try again." };
    }
    if (!isObject(parsed)) return { ok: false, error: ".claude/settings.local.json doesn't hold a JSON object. Fix it by hand." };
    settings = parsed;
  }
  if (settings.hooks !== undefined && !isObject(settings.hooks))
    return { ok: false, error: `"hooks" in .claude/settings.local.json isn't an object. Fix it by hand.` };

  const hooks: Json = { ...((settings.hooks as Json | undefined) ?? {}) };
  for (const { event, matcher } of HOOK_EVENTS) {
    const current = hooks[event];
    if (current !== undefined && !Array.isArray(current))
      return { ok: false, error: `"hooks.${event}" in .claude/settings.local.json isn't a list. Fix it by hand.` };
    if (exe !== null && isCurrent(current ?? [], hookCommand(exe), matcher)) continue;
    const groups = withoutHorizon(current ?? []);
    if (exe !== null) groups.push({ ...(matcher ? { matcher } : {}), hooks: [{ type: "command", command: hookCommand(exe) }] });
    if (groups.length > 0) hooks[event] = groups;
    else delete hooks[event];
  }

  const next: Json = { ...settings };
  if (Object.keys(hooks).length > 0) next.hooks = hooks;
  else delete next.hooks;

  // Nothing changed (e.g. the hooks are already there and current): keep the file byte for byte.
  if (text !== null && JSON.stringify(next) === JSON.stringify(settings)) return { ok: true, text };
  // Only Horizon's hooks were in it, so the file was Horizon's.
  if (Object.keys(next).length === 0) return { ok: true, text: null };

  const eol = text?.includes("\r\n") ? "\r\n" : "\n";
  return { ok: true, text: JSON.stringify(next, null, 2).replace(/\n/g, eol) + eol };
}
