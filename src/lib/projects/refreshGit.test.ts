import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GIT_REFRESH_MS, refreshGit } from "./refreshGit";

describe("refreshGit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", new EventTarget());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reads now, on the timer and on focus, but never twice at once", async () => {
    let finish: (v: number) => void = () => {};
    const read = vi.fn(() => new Promise<number>((r) => (finish = r)));
    const got: number[] = [];
    const stop = refreshGit(read, (v) => got.push(v), () => {});
    expect(read).toHaveBeenCalledTimes(1);
    // Still running: the timer and a focus are skipped.
    vi.advanceTimersByTime(GIT_REFRESH_MS);
    window.dispatchEvent(new Event("focus"));
    expect(read).toHaveBeenCalledTimes(1);
    finish(1);
    await vi.waitFor(() => expect(got).toEqual([1]));
    window.dispatchEvent(new Event("focus"));
    expect(read).toHaveBeenCalledTimes(2);
    stop();
  });

  it("drops an answer that comes after stop", async () => {
    let finish: (v: number) => void = () => {};
    const onData = vi.fn();
    const stop = refreshGit(() => new Promise<number>((r) => (finish = r)), onData, () => {});
    stop();
    finish(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(onData).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("focus"));
    vi.advanceTimersByTime(GIT_REFRESH_MS * 2);
    expect(onData).not.toHaveBeenCalled();
  });
});
