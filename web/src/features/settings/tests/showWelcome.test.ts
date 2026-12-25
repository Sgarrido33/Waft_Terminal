import { commands } from "@/core/commands";
import { expect, it, vi } from "vitest";
import { showWelcome } from "../showWelcome";

const native = vi.hoisted(() => ({
  label: "settings",
  close: vi.fn(async () => {}),
  setFocus: vi.fn(async () => {}),
}));
vi.mock("@/core/commands", () => ({
  commands: { settingsUpdate: vi.fn(async () => 1) },
}));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => native }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  WebviewWindow: { getByLabel: async () => native },
}));

it("takes settings out of the way of the screen it opens", async () => {
  await showWelcome("agents");
  expect(commands.settingsUpdate).toHaveBeenCalledWith(
    { welcome: "agents" },
    null,
  );
  expect(native.setFocus).toHaveBeenCalledOnce();
  expect(native.close).toHaveBeenCalledOnce();
  native.label = "main";
  await showWelcome("new");
  expect(native.close).toHaveBeenCalledOnce();
});
