import { describe, expect, it } from "vitest";
import { hookCommand, isHorizonCommand, withHooks } from "./claudeHooks";

const EXE = "C:/Program Files/Horizon/horizon.exe";
const OLD = "D:/dev/horizon/src-tauri/target/debug/horizon.exe";
const text = (r: ReturnType<typeof withHooks>) => {
  if (!r.ok) throw new Error(r.error);
  return r.text;
};
const parse = (t: string | null) => JSON.parse(t ?? "null");
const ours = (exe: string) => [{ type: "command", command: hookCommand(exe) }];
const horizonOnly = (exe: string) => ({
  hooks: {
    SessionStart: [{ hooks: ours(exe) }],
    PostToolUse: [{ matcher: "Edit|Write|MultiEdit", hooks: ours(exe) }],
    SessionEnd: [{ hooks: ours(exe) }],
  },
});
const userHook = { matcher: "Bash", hooks: [{ type: "command", command: "npm run lint" }] };

describe("hookCommand / isHorizonCommand", () => {
  it("quotes the path with forward slashes", () => {
    expect(hookCommand("C:\\Program Files\\Horizon\\horizon.exe")).toBe(`"C:/Program Files/Horizon/horizon.exe" hook`);
  });

  it("recognises Horizon's command wherever horizon.exe is, and nothing else", () => {
    expect(isHorizonCommand(hookCommand(EXE))).toBe(true);
    expect(isHorizonCommand(`"C:\\x\\Horizon.EXE" hook`)).toBe(true);
    expect(isHorizonCommand("horizon hook")).toBe(true);
    expect(isHorizonCommand("npm run lint")).toBe(false);
    expect(isHorizonCommand(`"C:/x/not-horizon.exe" hook`)).toBe(false);
    expect(isHorizonCommand(`"C:/x/horizon.exe" hook --other`)).toBe(false);
    expect(isHorizonCommand(42)).toBe(false);
  });
});

describe("withHooks", () => {
  it("creates the file with Horizon's three hooks", () => {
    expect(parse(text(withHooks(null, EXE)))).toEqual(horizonOnly(EXE));
    expect(text(withHooks(null, EXE))).toMatch(/^\{\n {2}"hooks"[\s\S]*\}\n$/);
  });

  it("leaves a missing file missing when turned off", () => {
    expect(text(withHooks(null, null))).toBeNull();
  });

  it("deletes the file again when only Horizon's hooks were in it", () => {
    expect(text(withHooks(text(withHooks(null, EXE)), null))).toBeNull();
  });

  it("keeps the user's settings and hooks, and puts them back exactly when turned off", () => {
    const original = JSON.stringify({ permissions: { allow: ["Bash(ls:*)"] }, hooks: { PostToolUse: [userHook], Stop: [userHook] } }, null, 2) + "\n";
    const on = text(withHooks(original, EXE));
    expect(parse(on)).toEqual({
      permissions: { allow: ["Bash(ls:*)"] },
      hooks: {
        PostToolUse: [userHook, { matcher: "Edit|Write|MultiEdit", hooks: ours(EXE) }],
        Stop: [userHook],
        SessionStart: [{ hooks: ours(EXE) }],
        SessionEnd: [{ hooks: ours(EXE) }],
      },
    });
    expect(text(withHooks(on, null))).toBe(original);
  });

  it("changes nothing when the hooks are already current, wherever they sit", () => {
    const current = horizonOnly(EXE);
    current.hooks.PostToolUse.push(userHook);
    const t = JSON.stringify(current, null, 4);
    expect(text(withHooks(t, EXE))).toBe(t);
  });

  it("points old hooks at the new horizon.exe (and keeps the user's hooks in the same group)", () => {
    const old = horizonOnly(OLD);
    old.hooks.SessionStart[0].hooks.push({ type: "command", command: "echo hi" });
    const fixed = parse(text(withHooks(JSON.stringify(old), EXE)));
    expect(fixed.hooks.SessionStart).toEqual([{ hooks: [{ type: "command", command: "echo hi" }] }, { hooks: ours(EXE) }]);
    expect(fixed.hooks.PostToolUse).toEqual([{ matcher: "Edit|Write|MultiEdit", hooks: ours(EXE) }]);
  });

  it("removes duplicates left by two copies of Horizon", () => {
    const twice = horizonOnly(EXE);
    twice.hooks.SessionEnd.push({ hooks: ours(OLD) });
    expect(parse(text(withHooks(JSON.stringify(twice), EXE)))).toEqual(horizonOnly(EXE));
  });

  it("keeps Windows line endings", () => {
    const t = text(withHooks('{\r\n  "model": "opus"\r\n}\r\n', EXE));
    expect(t).toContain('\r\n  "model": "opus",\r\n');
    expect(t?.replace(/\r\n/g, "")).not.toContain("\n");
  });

  it("refuses files it can't read safely, instead of overwriting them", () => {
    for (const bad of ["{ broken", "[]", '{"hooks": []}', '{"hooks": {"SessionStart": {}}}']) {
      expect(withHooks(bad, EXE).ok, bad).toBe(false);
    }
  });

  it("treats an empty file like a missing one", () => {
    expect(parse(text(withHooks("", EXE)))).toEqual(horizonOnly(EXE));
    expect(text(withHooks("", null))).toBe("");
  });
});
