import {
  AlertDialog as WaftAlertDialog,
  Dialog as WaftDialog,
} from "@/ui/dialog";
import { quietSolid } from "@/ui/tests/quietSolid";
import * as AlertDialog from "@kobalte/core/alert-dialog";
import * as Dialog from "@kobalte/core/dialog";
import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { createSignal, flush, Show } from "solid-js";
import { expect, it, vi } from "vitest";

it.each([
  ["dialog", Dialog],
  ["alertdialog", AlertDialog],
] as const)(
  "gates Kobalte %s focus, dismissal and teardown",
  async (role, api) => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    try {
      await quietSolid(async () => {
        const {
          Root,
          Trigger,
          Portal,
          Overlay,
          Content,
          Title,
          Description,
          CloseButton,
        } = api;
        const confirm = vi.fn();
        const ui = render(() => (
          <Root>
            <Trigger>Open</Trigger>
            <Portal>
              <Overlay data-testid="overlay" />
              <Content>
                <Title>Confirmation</Title>
                <Description>Confirm the operation</Description>
                <CloseButton aria-label="Cancel">Cancel</CloseButton>
                <CloseButton aria-label="Confirm" onClick={confirm}>
                  Confirm
                </CloseButton>
              </Content>
            </Portal>
          </Root>
        ));
        const trigger = screen.getByRole("button", { name: "Open" });
        const modal = () => screen.queryByRole(role, { name: "Confirmation" });
        const cancel = () => screen.getByRole("button", { name: "Cancel" });
        const open = async () => {
          trigger.focus();
          fireEvent.click(trigger);
          flush();
          await waitFor(() => {
            expect(modal()).toBeTruthy();
            expect(document.activeElement).toBe(cancel());
          });
        };
        const closed = async () => {
          flush();
          await waitFor(() => {
            expect(modal()).toBeNull();
            expect(document.activeElement).toBe(trigger);
          });
        };
        try {
          await open();
          fireEvent.keyDown(cancel(), { key: "Tab", shiftKey: true });
          const action = screen.getByRole("button", { name: "Confirm" });
          expect(document.activeElement).toBe(action);
          fireEvent.click(action);
          await closed();
          expect(confirm).toHaveBeenCalledOnce();

          await open();
          fireEvent.keyDown(cancel(), { key: "Escape" });
          await closed();

          await open();
          await new Promise((resolve) => setTimeout(resolve, 0));
          fireEvent.pointerDown(screen.getByTestId("overlay"), {
            button: 0,
            pointerType: "mouse",
          });
          await closed();

          await open();
        } finally {
          ui.unmount();
          flush();
        }
        expect(modal()).toBeNull();
        expect(document.body.style.pointerEvents).toBe("");
      });
    } finally {
      scrollTo.mockRestore();
    }
  },
);

it.each([
  ["dialog", WaftDialog],
  ["alertdialog", WaftAlertDialog],
] as const)(
  "animates a closed %s while releasing Escape and focus to the dialog below",
  async (role, UpperDialog) => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false })),
    );
    try {
      await quietSolid(async () => {
        const [lower, setLower] = createSignal(true);
        const [upper, setUpper] = createSignal(false);
        const closeLower = vi.fn(() => setLower(false));
        const closeUpper = vi.fn(() => setUpper(false));
        const view = render(() => (
          <>
            <Show when={lower()}>
              <WaftDialog title="Lower" onDismiss={closeLower}>
                <button type="button" onClick={() => setUpper(true)}>
                  Open upper
                </button>
              </WaftDialog>
            </Show>
            <Show when={upper()}>
              <UpperDialog
                title="Upper"
                description="Upper description"
                onDismiss={closeUpper}
              >
                <div data-test-scroll="">
                  <button type="button">Upper action</button>
                </div>
              </UpperDialog>
            </Show>
          </>
        ));
        try {
          const opener = await screen.findByRole("button", {
            name: "Open upper",
          });
          opener.focus();
          fireEvent.click(opener);
          const action = await screen.findByRole("button", {
            name: "Upper action",
          });
          await waitFor(() => expect(document.activeElement).toBe(action));
          const scroller = action.parentElement;
          if (!scroller) throw new Error("Missing scroll container");
          scroller.scrollTop = 42;
          scroller.scrollLeft = 7;
          fireEvent.scroll(scroller);

          fireEvent.keyDown(action, { key: "Escape" });
          flush();
          expect(closeUpper).toHaveBeenCalledOnce();
          expect(screen.queryByRole(role, { name: "Upper" })).toBeNull();

          const visual = document.querySelector<HTMLElement>(
            `[aria-hidden="true"][inert] [data-slot="${role === "dialog" ? "dialog" : "alert-dialog"}-content"][data-closed]`,
          );
          if (!visual) throw new Error("Missing exit surface");
          expect(visual.textContent).toContain("Upper");
          expect(visual.style.pointerEvents).toBe("none");
          const exitingScroller = visual.querySelector("[data-test-scroll]");
          expect(exitingScroller?.scrollTop).toBe(42);
          expect(exitingScroller?.scrollLeft).toBe(7);
          await waitFor(() => expect(document.activeElement).toBe(opener));

          fireEvent.keyDown(opener, { key: "Escape" });
          flush();
          expect(closeLower).toHaveBeenCalledOnce();
          expect(screen.queryByRole("dialog", { name: "Lower" })).toBeNull();

          fireEvent.animationEnd(visual);
          expect(visual.isConnected).toBe(false);
          await waitFor(() =>
            expect(document.querySelector("[inert] [data-closed]")).toBeNull(),
          );
        } finally {
          view.unmount();
        }
      });
    } finally {
      scrollTo.mockRestore();
      vi.unstubAllGlobals();
    }
  },
);

it("tears down a dialog immediately when reduced motion is enabled", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: true })),
  );
  try {
    await quietSolid(async () => {
      const [open, setOpen] = createSignal(true);
      const view = render(() => (
        <Show when={open()}>
          <WaftDialog title="Reduced motion" onDismiss={() => setOpen(false)}>
            <button type="button">Dialog action</button>
          </WaftDialog>
        </Show>
      ));
      try {
        const action = await screen.findByRole("button", {
          name: "Dialog action",
        });
        fireEvent.keyDown(action, { key: "Escape" });
        flush();
        expect(
          document.querySelector('[data-slot="dialog-content"]'),
        ).toBeNull();
      } finally {
        view.unmount();
      }
    });
  } finally {
    scrollTo.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("returns focus past a dialog that opened as another one closed", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  try {
    await quietSolid(async () => {
      const [shown, setShown] = createSignal<"first" | "second">();
      const view = render(() => (
        <>
          <input aria-label="Terminal" />
          <Show when={shown() === "first"}>
            <WaftDialog title="First" onDismiss={() => setShown(undefined)}>
              <button type="button">First action</button>
            </WaftDialog>
          </Show>
          <Show when={shown() === "second"}>
            <WaftDialog title="Second" onDismiss={() => setShown(undefined)}>
              <button type="button">Second action</button>
            </WaftDialog>
          </Show>
        </>
      ));
      try {
        const terminal = screen.getByRole("textbox", { name: "Terminal" });
        terminal.focus();
        setShown("first");
        const first = await screen.findByRole("button", {
          name: "First action",
        });
        await waitFor(() => expect(document.activeElement).toBe(first));

        // As the command palette does: the next one opens before focus is back.
        fireEvent.keyDown(first, { key: "Escape" });
        flush();
        expect(document.activeElement).toBe(document.body);
        setShown("second");
        const second = await screen.findByRole("button", {
          name: "Second action",
        });
        await waitFor(() => expect(document.activeElement).toBe(second));

        fireEvent.keyDown(second, { key: "Escape" });
        await waitFor(() => expect(document.activeElement).toBe(terminal));
      } finally {
        view.unmount();
      }
    });
  } finally {
    scrollTo.mockRestore();
  }
});
