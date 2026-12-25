import { StatusBar } from "@/features/statusbar/StatusBar";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({
  listSubdirs: vi.fn(),
  wslListDistros: vi.fn(),
}));
vi.mock("@/core/commands", () => ({ commands: native }));
vi.mock("@/core/platform", () => ({ IS_WINDOWS: true }));

afterEach(cleanup);

it("loads native subfolders for the active workspace and keeps the path topic authoritative", async () => {
  native.listSubdirs.mockResolvedValue(["src"]);
  const [cwd, setCwd] = createSignal("/home/dev/project");
  const [privateActive, setPrivateActive] = createSignal(true);
  const onCd = vi.fn();
  const view = render(() => (
    <StatusBar
      cwd={cwd()}
      home="/home/dev"
      onCd={onCd}
      privateActive={privateActive()}
      showHidden
      environment={{ kind: "wsl", distro: "Debian" }}
      diagnostics={{ errors: 1, warnings: 2 }}
    />
  ));
  expect(await view.findByText("Private: hidden from AI")).toBeDefined();
  expect(view.getByText("1")).toBeDefined();
  expect(view.getByText("2")).toBeDefined();
  expect(native.listSubdirs).not.toHaveBeenCalled();
  view.getByRole("button", { name: "Home" }).click();
  expect(onCd).toHaveBeenCalledWith("/home/dev");
  const project = view.getByRole("button", { name: "project" });
  project.click();
  flush();
  await screen.findByRole("option", { name: "src" });
  expect(native.listSubdirs).toHaveBeenCalledWith("/home/dev/project", true, {
    kind: "wsl",
    distro: "Debian",
  });
  const input = screen.getByRole("combobox", { name: "Folder" });
  await vi.waitFor(() => expect(document.activeElement).toBe(input));
  fireEvent.keyDown(input, { key: "Escape" });
  flush();
  await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  project.click();
  flush();
  (await screen.findByRole("option", { name: "src" })).click();
  flush();
  expect(onCd).toHaveBeenCalledWith("/home/dev/project/src");
  expect(view.getByRole("button", { name: "project" })).toBeDefined();
  setCwd("/home/dev/project/src");
  setPrivateActive(false);
  flush();
  expect(view.getByRole("button", { name: "src" })).toBeDefined();
  expect(view.queryByText("Private: hidden from AI")).toBeNull();
});

it("queries WSL distros on demand and routes workspace selection through the supplied action", async () => {
  native.wslListDistros.mockResolvedValue([{ name: "Debian" }]);
  const onWorkspaceChange = vi.fn();
  const view = render(() => (
    <StatusBar
      cwd={null}
      home={null}
      privateActive={false}
      onCd={vi.fn()}
      onWorkspaceChange={onWorkspaceChange}
    />
  ));
  expect(native.wslListDistros).not.toHaveBeenCalled();
  view.getByRole("button", { name: "Workspace environment" }).click();
  flush();
  (await screen.findByRole("menuitem", { name: "WSL: Debian" })).click();
  expect(onWorkspaceChange).toHaveBeenCalledWith({
    kind: "wsl",
    distro: "Debian",
  });
});

it("says how many panes get what is typed, and stops with one press", () => {
  const onStop = vi.fn();
  const [count, setCount] = createSignal(0);
  const view = render(() => (
    <StatusBar
      cwd={null}
      home={null}
      onCd={vi.fn()}
      privateActive={false}
      environment={{ kind: "local" }}
      together={count() ? { count: count(), onStop } : undefined}
    />
  ));
  expect(view.queryByRole("button", { name: /^Typing/ })).toBeNull();
  setCount(3);
  flush();
  view.getByRole("button", { name: "Typing in 3 panes" }).click();
  expect(onStop).toHaveBeenCalledOnce();
});
