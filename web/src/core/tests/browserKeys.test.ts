import { blockBrowserKeys } from "@/core/browserKeys";
import { InlineRename } from "@/ui/InlineRename";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, expect, it } from "vitest";

afterEach(cleanup);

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

it("blocks them while a tab is renamed, a field that keeps its keys", () => {
  const stop = blockBrowserKeys(true);
  render(() =>
    InlineRename({
      initial: "web",
      label: "Name",
      onCommit() {},
      onCancel() {},
    }),
  );
  const field = screen.getByRole("textbox", { name: "Name" });
  // fireEvent gives false for a key whose default was prevented.
  expect(fireEvent.keyDown(field, { key: "F5" })).toBe(false);
  expect(fireEvent.keyDown(field, { key: "r", ctrlKey: true })).toBe(false);
  expect(fireEvent.keyDown(field, { key: "r" })).toBe(true);
  stop?.();
  expect(fireEvent.keyDown(field, { key: "F5" })).toBe(true);
});
