import { afterEach, beforeEach, expect, it, vi } from "vitest";

const load = () => import("../opening");
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
});
afterEach(() => vi.useRealTimers());

it("waits for the first screen and one painted frame", async () => {
  const { firstScreen, firstScreenReady, hasOpened } = await load();
  const shown = vi.fn();
  void firstScreen().then(shown);
  await vi.advanceTimersByTimeAsync(1000);
  expect(shown).not.toHaveBeenCalled();
  expect(hasOpened()).toBe(false);
  firstScreenReady();
  expect(hasOpened()).toBe(true);
  await vi.advanceTimersByTimeAsync(100);
  expect(shown).toHaveBeenCalledOnce();
});

it("does not wait for a frame that a hidden window never gets", async () => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  const { firstScreen, firstScreenReady } = await load();
  const shown = vi.fn();
  void firstScreen().then(shown);
  firstScreenReady();
  await vi.advanceTimersByTimeAsync(100);
  expect(shown).toHaveBeenCalledOnce();
  vi.unstubAllGlobals();
});

it("shows the window in the end, whatever happened", async () => {
  const { firstScreen } = await load();
  const shown = vi.fn();
  void firstScreen().then(shown);
  await vi.advanceTimersByTimeAsync(3000);
  expect(shown).toHaveBeenCalledOnce();
});
