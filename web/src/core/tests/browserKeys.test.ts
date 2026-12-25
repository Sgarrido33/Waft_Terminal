import { blockBrowserKeys } from "@/core/browserKeys";
import { expect, it } from "vitest";

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", {
    key,
    cancelable: true,
    bubbles: true,
    ...init,
  });
  document.body.dispatchEvent(event);
  return event.defaultPrevented;
}

it("never lets WebView2 reload the page, which would end every agent", () => {
  const stop = blockBrowserKeys(true);
  expect(press("F5")).toBe(true);
  expect(press("F5", { ctrlKey: true })).toBe(true);
  expect(press("r", { ctrlKey: true })).toBe(true);
  expect(press("R", { ctrlKey: true, shiftKey: true })).toBe(true);
  for (const key of ["f", "p", "s", "j"])
    expect(press(key, { ctrlKey: true })).toBe(true);
  // Editing, typing and AltGr stay as they are.
  for (const key of ["a", "c", "v", "x", "z", "y"])
    expect(press(key, { ctrlKey: true })).toBe(false);
  expect(press("r")).toBe(false);
  expect(press("r", { ctrlKey: true, altKey: true })).toBe(false);
  expect(press("F2")).toBe(false);
  stop?.();
  expect(press("F5")).toBe(false);
  expect(blockBrowserKeys(false)).toBeUndefined();
});
