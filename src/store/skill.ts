// Installing, updating and removing Horizon's Claude skill (docs/SPEC.md → 4.5).
import { create } from "zustand";
import * as api from "@/lib/projects/api";
import { skillFile, skillState, type SkillState } from "@/lib/projects/skill";

type SkillStore = {
  /** `null` until it's been looked at (or when it can't be read). */
  state: SkillState | null;
  /** Where SKILL.md is, or would be. */
  path: string | null;
  text: string | null;
  error: string | null;
  load: () => Promise<void>;
  /** Writes this Horizon's version. A copy Horizon didn't write, or that you changed, goes to the Recycle Bin first. */
  install: () => Promise<void>;
  remove: () => Promise<void>;
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const useSkill = create<SkillStore>((set, get) => {
  const load = async () => {
    try {
      const { path, text } = await api.readClaudeSkill();
      set({ path, text, state: skillState(text), error: null });
    } catch (e) {
      set({ state: null, error: message(e) });
    }
  };
  /** Runs a write, then looks again, so the page always shows what's really there. */
  const write = async (text: string | null) => {
    const { state, text: expected } = get();
    try {
      await api.writeClaudeSkill(text, expected, state === "changed" || state === "other");
    } catch (e) {
      await load();
      throw e;
    }
    await load();
  };
  return { state: null, path: null, text: null, error: null, load, install: () => write(skillFile()), remove: () => write(null) };
});

/** Once per start: brings an installed copy up to date. One that's missing, changed or not Horizon's is left alone. */
let checked = false;
export async function updateSkill(): Promise<void> {
  // React runs start-up effects twice in development.
  if (checked || !api.isTauri()) return;
  checked = true;
  await useSkill.getState().load();
  if (useSkill.getState().state === "outdated") {
    await useSkill
      .getState()
      .install()
      .catch((e) => console.warn(`Couldn't update the Claude skill: ${message(e)}`));
  }
}
