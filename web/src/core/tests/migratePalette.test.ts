import { migratePalette } from "@/core/migratePalette";
import { beforeEach, expect, it, vi } from "vitest";

const save = vi.hoisted(() => vi.fn());
vi.mock("@/core/commands", () => ({
  commands: { paletteMigrateLegacy: save },
}));

beforeEach(() => {
  localStorage.clear();
  save.mockReset();
});

it("waits for the native store before removing the exact values handed over", async () => {
  localStorage.setItem("waft-palette-mru", '{"cmd":123}');
  localStorage.setItem("waft-palette-recent-files", "{}");
  localStorage.setItem("waft:updater:last-check", "123");
  localStorage.setItem("other", "keep");
  save.mockImplementation(async () => {
    expect(localStorage.length).toBe(4);
    localStorage.setItem("waft:updater:last-check", "456");
  });
  await migratePalette(localStorage);
  expect(save).toHaveBeenCalledWith({
    mru: '{"cmd":123}',
    recentFiles: "{}",
    lastCheck: "123",
  });
  expect(localStorage.getItem("waft-palette-mru")).toBeNull();
  expect(localStorage.getItem("waft-palette-recent-files")).toBeNull();
  expect(localStorage.getItem("waft:updater:last-check")).toBe("456");
  expect(localStorage.getItem("other")).toBe("keep");
});

it("retains the source on failure and retries after reload", async () => {
  localStorage.setItem("waft:updater:last-check", "123");
  save.mockRejectedValueOnce(new Error("disk full"));
  await expect(migratePalette(localStorage)).rejects.toThrow("disk full");
  expect(localStorage.getItem("waft:updater:last-check")).toBe("123");
  await migratePalette(localStorage);
  expect(localStorage.length).toBe(0);
});
