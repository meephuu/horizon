// Calls into the Rust side (src-tauri/src/files.rs).
import { invoke, isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { Config, ProjectFiles } from "./model";
import type { WriteOutcome } from "./save";

export { isTauri };

export const readConfig = () => invoke<string | null>("read_config");
export const writeConfig = (config: Config) => invoke<void>("write_config", { text: JSON.stringify(config, null, 2) + "\n" });
export const readProject = (path: string) => invoke<ProjectFiles>("read_project", { path });
/** Saves roadmap.md only if it still has the text `expected` (see files.rs). */
export const writeRoadmap = (path: string, text: string, expected: string) =>
  invoke<WriteOutcome>("write_roadmap", { path, text, expected });
export const createProject = (path: string, projectJson: string, roadmap: string) =>
  invoke<void>("create_project", { path, projectJson, roadmap });

/** Native folder picker. `null` when cancelled. */
export async function pickFolder(): Promise<string | null> {
  const picked = await open({ directory: true, multiple: false, title: "Add a project folder" });
  return typeof picked === "string" ? picked : null;
}
