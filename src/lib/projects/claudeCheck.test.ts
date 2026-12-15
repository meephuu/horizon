import { describe, expect, it } from "vitest";
import { checkReady, checkRows } from "./claudeCheck";

const all = { vscode: "C:/VS Code/Code.exe", extension: "2.1.346", cli: "C:/bin/claude.exe", cliVersion: "2.1.346" };
const none = { vscode: null, extension: null, cli: null, cliVersion: null };

describe("checkRows", () => {
  it("shows versions when everything is there", () => {
    const rows = checkRows(all, "vscode");
    expect(rows.map((r) => [r.label, r.state, r.detail])).toEqual([
      ["VS Code", "ok", "Found"],
      ["Claude Code extension", "ok", "v2.1.346"],
      ["claude command", "ok", "v2.1.346"],
    ]);
    expect(checkReady(rows, "vscode")).toBe(true);
  });

  it("only counts what the chosen app needs as missing", () => {
    const vscodeOnly = { ...none, vscode: all.vscode, extension: all.extension };
    expect(checkRows(vscodeOnly, "vscode").map((r) => r.state)).toEqual(["ok", "ok", "optional"]);
    expect(checkReady(checkRows(vscodeOnly, "vscode"), "vscode")).toBe(true);

    expect(checkRows(vscodeOnly, "terminal").map((r) => r.state)).toEqual(["ok", "ok", "missing"]);
    expect(checkReady(checkRows(vscodeOnly, "terminal"), "terminal")).toBe(false);

    expect(checkRows(none, "vscode").map((r) => r.state)).toEqual(["missing", "missing", "optional"]);
    expect(checkRows(none, "desktop").map((r) => r.state)).toEqual(["optional", "optional", "optional"]);
    expect(checkReady(checkRows(none, "desktop"), "desktop")).toBeNull();
  });

  it("says Found when the command didn't answer with a version", () => {
    expect(checkRows({ ...all, cliVersion: null }, "terminal")[2].detail).toBe("Found");
  });
});
