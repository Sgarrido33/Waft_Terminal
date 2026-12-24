import { cleanup, fireEvent, render, waitFor } from "@solidjs/testing-library";
import { afterEach, expect, it, vi } from "vitest";
import { AboutGroups } from "../AboutSection";
import { SettingsProvider } from "../form";

const state = vi.hoisted(() => ({
  openUrl: vi.fn(async () => {}),
  platform: vi.fn(() => "windows"),
}));
vi.mock("@/core/state", () => ({ useTopic: () => ({ value: {} }) }));
vi.mock("@/core/commands", () => ({ commands: {} }));
vi.mock("@tauri-apps/api/app", () => ({
  getVersion: async () => "0.1.0",
  getName: async () => "Warp_Alt",
}));
vi.mock("@tauri-apps/plugin-os", () => ({
  platform: state.platform,
  arch: () => "x86_64",
}));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: state.openUrl }));
afterEach(cleanup);

const show = () =>
  render(() => (
    <SettingsProvider>
      <AboutGroups />
    </SettingsProvider>
  ));

it("shows the version and credits the project it is based on", async () => {
  const view = show();
  expect(await view.findByText(/^Windows · x86_64 · v0\.1\.0/)).toBeTruthy();
  expect(view.queryByRole("button", { name: /update/i })).toBeNull();
  fireEvent.click(view.getByRole("button", { name: "Based on Terax" }));
  expect(state.openUrl).toHaveBeenCalledWith(
    "https://github.com/crynta/terax-ai",
  );
});

it("keeps the version and leaves the platform line empty when the OS plugin fails", async () => {
  state.platform.mockImplementationOnce(() => {
    throw new Error("Platform unavailable");
  });
  const view = show();
  await waitFor(() => expect(view.getByText(/^v0\.1\.0 ·/)).toBeTruthy());
  expect(view.queryByText(/Windows/)).toBeNull();
  expect(view.queryByRole("alert")).toBeNull();
});
