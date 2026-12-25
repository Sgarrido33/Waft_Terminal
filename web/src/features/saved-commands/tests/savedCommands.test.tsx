import { commands, type SavedCommand } from "@/core/commands";
import FillCommand from "@/features/saved-commands/FillCommand";
import { keepCommand } from "@/features/saved-commands/keepCommand";
import { commandParts, fillCommand } from "@/features/saved-commands/parts";
import SavedCommands from "@/features/saved-commands/SavedCommands";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

const said = vi.hoisted(() => ({
  message: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/ui/toast", () => ({ toast: said }));
vi.mock("@/core/commands", () => ({ commands: { settingsUpdate: vi.fn() } }));

beforeAll(() => import("@/ui/dialog-surface"));
afterEach(() => {
  cleanup();
  // A closed dialog stays for a moment to fade out.
  document.body.replaceChildren();
  vi.clearAllMocks();
});

/** Its list changes with the settings, as in the app. */
const showLive = (...names: string[]) => {
  const [saved, setSaved] = createSignal<readonly SavedCommand[]>(
    names.map((name) => ({ id: name, name, command: `echo ${name}` })),
  );
  vi.mocked(commands.settingsUpdate).mockImplementation(async (patch) => {
    setSaved(patch.savedCommands ?? []);
    return 1;
  });
  const onUse = vi.fn();
  const onDismiss = vi.fn();
  render(() => (
    <SavedCommands saved={saved()} onUse={onUse} onDismiss={onDismiss} />
  ));
  return { onUse, onDismiss, names: () => saved().map(({ name }) => name) };
};
/** With the keyboard, so the button has the focus. */
const press = (button: HTMLElement) => {
  button.focus();
  button.click();
  flush();
};

const write = (label: string, value: string) => {
  const field = screen.getByLabelText(label) as HTMLInputElement;
  field.value = value;
  fireEvent.input(field);
  flush();
};

// biome-ignore-start lint/suspicious/noTemplateCurlyInString: $ before a part is what is tested
it("finds every part once and leaves other braces alone", () => {
  const command =
    "docker logs {{ box }} --format '{{.Names}}' -n {{lines:50}} {{box:web}} ${{x}} {{año}}";
  expect(commandParts(command)).toEqual([
    { name: "box", usual: "web" },
    { name: "lines", usual: "50" },
    { name: "x", usual: "" },
    { name: "año", usual: "" },
  ]);
  expect(
    fillCommand(command, { box: "$&", lines: "5", x: "y", año: "2026" }),
  ).toBe("docker logs $& --format '{{.Names}}' -n 5 $& $y 2026");
  expect(commandParts("echo {{}} {{a{b}} { {c} }")).toEqual([]);
});
// biome-ignore-end lint/suspicious/noTemplateCurlyInString: $ before a part is what is tested

it("asks for the parts and inserts the finished command", async () => {
  const onInsert = vi.fn();
  render(() => (
    <FillCommand
      command={{
        id: "a",
        name: "Switch",
        command: "git checkout {{branch:main}}",
      }}
      onInsert={onInsert}
      onDismiss={vi.fn()}
    />
  ));
  const input = (await screen.findByLabelText("branch")) as HTMLInputElement;
  expect(input.value).toBe("main");
  expect(screen.getByRole("status").textContent).toBe("git checkout main");
  input.value = "dev";
  fireEvent.input(input);
  flush();
  expect(screen.getByRole("status").textContent).toBe("git checkout dev");
  screen.getByRole("button", { name: "Insert" }).click();
  expect(onInsert).toHaveBeenCalledExactlyOnceWith("git checkout dev");
});

it("scrolls many parts and keeps Insert in view", async () => {
  render(() => (
    <FillCommand
      command={{ id: "a", name: "Ask", command: "{{a}} {{b}} {{c}} {{d}}" }}
      onInsert={vi.fn()}
      onDismiss={vi.fn()}
    />
  ));
  const insert = await screen.findByRole("button", { name: "Insert" });
  const scroller = screen.getByLabelText("a").closest(".overflow-y-auto");
  expect(scroller?.contains(screen.getByLabelText("d"))).toBe(true);
  expect(scroller?.contains(screen.getByRole("status"))).toBe(true);
  expect(scroller?.contains(insert)).toBe(false);
  // No taller than the window, so there is something to scroll.
  expect(insert.closest("form")?.className).toMatch(/max-h-\S*100vh/);
});

it("keeps, uses and deletes commands", async () => {
  vi.mocked(commands.settingsUpdate).mockResolvedValue(1);
  const saved: SavedCommand = { id: "a", name: "Logs", command: "tail -f x" };
  const onUse = vi.fn();
  render(() => (
    <SavedCommands saved={[saved]} onUse={onUse} onDismiss={vi.fn()} />
  ));
  (await screen.findByRole("button", { name: /^Logs/ })).click();
  expect(onUse).toHaveBeenCalledExactlyOnceWith(saved);
  screen.getByRole("button", { name: "New command" }).click();
  flush();
  const text = screen.getByLabelText(
    "Command or prompt",
  ) as HTMLTextAreaElement;
  text.value = " pnpm test {{file}} ";
  screen.getByRole("button", { name: "Save" }).click();
  await vi.waitFor(() =>
    expect(commands.settingsUpdate).toHaveBeenCalledWith(
      {
        savedCommands: [
          saved,
          {
            id: expect.any(String),
            name: "pnpm test {{file}}",
            command: "pnpm test {{file}}",
          },
        ],
      },
      null,
    ),
  );
  (await screen.findByLabelText("Delete Logs")).click();
  expect(commands.settingsUpdate).toHaveBeenLastCalledWith(
    { savedCommands: [] },
    null,
  );
  // The list comes from the settings, which this test does not change.
  (await screen.findByRole("button", { name: "Undo" })).click();
  expect(commands.settingsUpdate).toHaveBeenLastCalledWith(
    { savedCommands: [saved] },
    null,
  );
  await vi.waitFor(() =>
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull(),
  );
});

it("brings back every deleted command, the last one first", async () => {
  const { names } = showLive("A", "B", "C");
  press(await screen.findByLabelText("Delete A"));
  await vi.waitFor(() => expect(names()).toEqual(["B", "C"]));
  press(await screen.findByLabelText("Delete B"));
  await vi.waitFor(() => expect(names()).toEqual(["C"]));
  // A form in between does not take the chance away.
  press(screen.getByRole("button", { name: "New command" }));
  press(screen.getByRole("button", { name: "Back" }));
  press(await screen.findByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(names()).toEqual(["B", "C"]));
  press(await screen.findByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(names()).toEqual(["A", "B", "C"]));
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
});

it("keeps the keyboard on Undo after a delete, away from the entries", async () => {
  const { names, onUse } = showLive("A", "B");
  press(await screen.findByLabelText("Delete A"));
  const undo = await screen.findByRole("button", { name: "Undo" });
  expect(document.activeElement).toBe(undo);
  press(undo);
  await vi.waitFor(() => expect(names()).toEqual(["A", "B"]));
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "New command" }),
  );
  expect(onUse).not.toHaveBeenCalled();
});

it("keeps what was typed through Escape and a press beside the form", async () => {
  const { onDismiss } = showLive("A");
  press(await screen.findByRole("button", { name: "New command" }));
  write("Command or prompt", "Review {{file}}");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const beside = document.querySelector('[data-slot="dialog-overlay"]');
  fireEvent.pointerDown(beside as Element, { button: 0, pointerType: "mouse" });
  const text = () =>
    screen.getByLabelText("Command or prompt") as HTMLTextAreaElement;
  fireEvent.keyDown(text(), { key: "Escape" });
  flush();
  expect(onDismiss).not.toHaveBeenCalled();
  press(screen.getByRole("button", { name: "New command" }));
  expect(text().value).toBe("Review {{file}}");
  press(screen.getByRole("button", { name: "Back" }));
  press(screen.getByRole("button", { name: "New command" }));
  expect(text().value).toBe("");
  press(screen.getByRole("button", { name: "Back" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(onDismiss).toHaveBeenCalledOnce();
});

it("asks for the command when only the name is there", async () => {
  showLive("A");
  press(await screen.findByRole("button", { name: "New command" }));
  write("Name", "Review");
  press(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByRole("alert").textContent).toBe(
    "Type a command or a prompt.",
  );
  expect(document.activeElement).toBe(
    screen.getByLabelText("Command or prompt"),
  );
  expect(commands.settingsUpdate).not.toHaveBeenCalled();
});

it("lets a name that is the command change with it", async () => {
  const { names } = showLive("A");
  const save = async (button: HTMLElement, command: string) => {
    press(button);
    write("Command or prompt", command);
    press(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "New command" });
  };
  const first = "x".repeat(79);
  await save(
    await screen.findByRole("button", { name: "New command" }),
    `${first} main`,
  );
  await save(screen.getByLabelText(`Edit ${first}`), "git switch main");
  await save(screen.getByLabelText("Edit A"), "ls");
  expect(names()).toEqual(["A", "git switch main"]);
});

it("says that a press puts the command at the prompt without running it", async () => {
  showLive("A");
  const description =
    "Choose one to put it at the prompt. Nothing runs until you press Enter.";
  await screen.findByRole("dialog", { name: "Saved commands", description });
  press(screen.getByRole("button", { name: "New command" }));
  expect(screen.queryByText(description)).toBeNull();
  cleanup();
  showLive();
  await screen.findByRole("button", { name: "New command" });
  expect(screen.queryByText(description)).toBeNull();
});

it("keeps a command that ran once, and says when it cannot", async () => {
  const update = vi.mocked(commands.settingsUpdate).mockResolvedValue(1);
  await keepCommand([], " pnpm test\n--run ");
  const item = {
    id: expect.any(String),
    name: "pnpm test",
    command: "pnpm test\n--run",
  };
  expect(update).toHaveBeenCalledExactlyOnceWith(
    { savedCommands: [item] },
    null,
  );
  expect(said.success).toHaveBeenCalledOnce();
  await keepCommand(
    [{ id: "a", name: "Tests", command: "pnpm test" }],
    "pnpm test",
  );
  expect(update).toHaveBeenCalledOnce();
  expect(said.message).toHaveBeenCalledOnce();
  update.mockRejectedValueOnce("Disk full");
  await keepCommand([], "ls");
  expect(said.error).toHaveBeenCalledWith(
    "Could not save this command",
    expect.objectContaining({ description: "Disk full" }),
  );
});
