import { EnvironmentDialog } from "@/app/EnvironmentDialog";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

beforeAll(() => import("@/ui/dialog-surface"));
afterEach(cleanup);

it("says what a switch closes before it does", async () => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(() => (
    <EnvironmentDialog
      environment={{ kind: "wsl", distro: "Ubuntu" }}
      tabs={3}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  ));
  expect(
    await screen.findByText("Switch this space to WSL (Ubuntu)?"),
  ).toBeDefined();
  expect(screen.getByText(/Its 3 tabs close.*Other spaces/)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Close tabs and switch" }),
  );
  expect(onConfirm).toHaveBeenCalledOnce();
});
