import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FolderPanel } from "../FolderPanel";

const native = vi.hoisted(() => ({
  listSubdirs: vi.fn(),
  listDrives: vi.fn(),
}));
vi.mock("@/core/commands", () => ({ commands: native }));
vi.mock("@/core/platform", () => ({ IS_WINDOWS: true }));

const TREE: Record<string, string[]> = {
  "C:/work": ["api", "web", "my-web"],
  "C:/work/web": ["src"],
  "C:/work/web/src": [],
  "C:/": ["work", "Users"],
  "D:/": ["fotos"],
};
beforeEach(() => {
  native.listSubdirs.mockImplementation(async (path: string) => {
    if (!TREE[path]) throw "os error 3";
    return TREE[path];
  });
  native.listDrives.mockResolvedValue(["C:/", "D:/"]);
});
afterEach(cleanup);

const open = (cwd = "C:\\work") => {
  const go = vi.fn();
  render(() => <FolderPanel cwd={cwd} home="C:\\Users\\Lenovo" onGo={go} />);
  const input = screen.getByRole<HTMLInputElement>("combobox");
  const key = (key: string, more = {}) => {
    fireEvent.keyDown(input, { key, ...more });
    flush();
  };
  const type = (value: string) => {
    fireEvent.input(input, { target: { value } });
    flush();
  };
  return { go, input, key, type };
};
const row = (name: string) => screen.findByRole("option", { name });
const chosen = () =>
  screen
    .getAllByRole("option")
    .find((option) => option.getAttribute("aria-selected") === "true")
    ?.textContent;

it("filters while typing and goes there with Enter", async () => {
  const { go, key, type } = open();
  await row("api");
  expect(chosen()).toBe("api");
  type("web");
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
    "web",
    "my-web",
  ]);
  key("ArrowDown");
  expect(chosen()).toBe("my-web");
  key("ArrowDown");
  key("Enter");
  expect(go).toHaveBeenCalledExactlyOnceWith("C:/work/web");
});

it("looks inside folders and back up without moving the terminal", async () => {
  const { go, input, key, type } = open();
  await row("web");
  type("web");
  key("Tab");
  await row("src");
  expect(input.value).toBe("");
  expect(chosen()).toBe("Go to web");
  key("Backspace");
  await row("api");
  key("ArrowLeft");
  await row("Users");
  key("ArrowLeft");
  await row("D:/");
  expect(go).not.toHaveBeenCalled();
  key("ArrowDown");
  key("ArrowRight");
  await row("fotos");
  key("Enter");
  expect(go).toHaveBeenCalledExactlyOnceWith("D:/");
});

it("takes a written path, and says when it cannot be read", async () => {
  const { go, key, type } = open();
  await row("api");
  type("D:\\fo");
  await row("fotos");
  key("Enter");
  expect(go).toHaveBeenCalledExactlyOnceWith("D:/fotos");
  type("Z:\\");
  expect((await screen.findByText("This folder cannot be read")).role).toBe(
    "status",
  );
});

it("draws a part of a huge folder and says how many are left", async () => {
  native.listSubdirs.mockResolvedValue(
    Array.from({ length: 5000 }, (_, index) => `pkg-${index}`),
  );
  open();
  await row("pkg-0");
  expect(screen.getAllByRole("option").length).toBeLessThan(210);
  expect(screen.getByRole("status").textContent).toMatch(/^4800 more/);
});
