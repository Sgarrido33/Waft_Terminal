import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, expect, it, vi } from "vitest";
import { SearchInline } from "../SearchInline";

afterEach(cleanup);

it("leaves Enter and Escape to the input method during composition", () => {
  const target = {
    kind: "terminal" as const,
    setQuery: vi.fn(),
    clearQuery: vi.fn(),
    findNext: vi.fn(),
    focus: vi.fn(),
  };
  const view = render(() => <SearchInline compact={false} target={target} />);
  const input = view.getByLabelText("Find in terminal");
  fireEvent.input(input, { target: { value: "query" } });
  for (const composition of [{ isComposing: true }, { keyCode: 229 }]) {
    for (const key of ["Enter", "Escape"]) {
      expect(fireEvent.keyDown(input, { key, ...composition })).toBe(true);
    }
  }
  expect(target.findNext).not.toHaveBeenCalled();
  expect(target.clearQuery).not.toHaveBeenCalled();
  expect(target.focus).not.toHaveBeenCalled();
  expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
  expect(target.findNext).toHaveBeenCalledExactlyOnceWith("query");
  expect(fireEvent.keyDown(input, { key: "Escape" })).toBe(false);
  expect(target.clearQuery).toHaveBeenCalledTimes(1);
  expect(target.focus).toHaveBeenCalledTimes(1);
});

it("says what it looks through, then what it found", () => {
  vi.useFakeTimers();
  let results: { current: number; total: number } | undefined;
  const target = {
    kind: "terminal" as const,
    setQuery: vi.fn(),
    clearQuery: vi.fn(),
    findNext: vi.fn(),
    results: () => results,
    focus: vi.fn(),
  };
  const view = render(() => (
    <SearchInline
      compact={false}
      target={target}
      paletteShortcut="Ctrl+Shift+P"
    />
  ));
  const input = view.getByLabelText("Find in terminal");
  const type = (value: string) => {
    fireEvent.input(input, { target: { value } });
    flush();
    vi.advanceTimersByTime(300);
    flush();
  };
  expect(view.queryByText(/Finds text/)).toBeNull();
  input.focus();
  flush();
  expect(view.getByText(/Finds text in the terminal/)).toBeDefined();
  expect(view.getByText(/press Ctrl\+Shift\+P/)).toBeDefined();
  results = { current: 2, total: 7 };
  type("err");
  expect(view.queryByText(/Finds text/)).toBeNull();
  expect(view.getByText("2/7")).toBeDefined();
  results = { current: 0, total: 0 };
  type("errx");
  expect(view.getByText('No matches for "errx".')).toBeDefined();
  // Not known yet, so it says nothing.
  results = undefined;
  type("errxy");
  expect(view.queryByText(/No matches/)).toBeNull();
  vi.useRealTimers();
});
