import ServersDialog from "@/features/servers/ServersDialog";
import { readAddress, sshCommand } from "@/features/servers/sshCommand";
import { commands, type SshServer } from "@/core/commands";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

vi.mock("@/core/commands", () => ({
  commands: { sshHosts: vi.fn(), settingsUpdate: vi.fn() },
}));

beforeAll(() => import("@/ui/dialog-surface"));
afterEach(() => {
  cleanup();
  // A closed dialog stays for a moment to fade out.
  document.body.replaceChildren();
  vi.clearAllMocks();
});

const own: SshServer = {
  id: "a",
  name: "Web",
  host: "10.0.0.5",
  user: "deploy",
  port: 2222,
};

const show = (servers: readonly SshServer[]) => {
  const onConnect = vi.fn();
  render(() => (
    <ServersDialog
      servers={servers}
      env={{ kind: "local" }}
      onConnect={onConnect}
      onDismiss={vi.fn()}
    />
  ));
  flush();
  return onConnect;
};
/** Its list changes with the settings, as in the app. */
const showLive = (...names: string[]) => {
  const [servers, setServers] = createSignal<readonly SshServer[]>(
    names.map((name) => ({ ...own, id: name, name })),
  );
  vi.mocked(commands.sshHosts).mockResolvedValue([]);
  vi.mocked(commands.settingsUpdate).mockImplementation(async (patch) => {
    setServers(patch.sshServers ?? []);
    return 1;
  });
  const onConnect = vi.fn();
  const onDismiss = vi.fn();
  render(() => (
    <ServersDialog
      servers={servers()}
      env={{ kind: "local" }}
      onConnect={onConnect}
      onDismiss={onDismiss}
    />
  ));
  return {
    onConnect,
    onDismiss,
    names: () => servers().map(({ name }) => name),
  };
};
/** With the keyboard, so the button has the focus. */
const press = (button: HTMLElement) => {
  button.focus();
  button.click();
  flush();
};
const type = (label: string, value: string) => {
  const input = screen.getByLabelText(label) as HTMLInputElement;
  input.value = value;
  fireEvent.input(input);
  flush();
};

const value = (label: string) =>
  (screen.getByLabelText(label) as HTMLInputElement).value;

it("connects with one press to added servers and to those of the ssh config", async () => {
  vi.mocked(commands.sshHosts).mockResolvedValue([
    { alias: "staging", hostName: "10.0.0.9", user: "me", port: 22 },
  ]);
  const onConnect = show([own]);
  const configured = await screen.findByRole("button", { name: /^staging/ });
  expect(configured.textContent).toContain("me@10.0.0.9");
  configured.click();
  expect(onConnect).toHaveBeenLastCalledWith("ssh staging");
  screen.getByRole("button", { name: /^Web/ }).click();
  expect(onConnect).toHaveBeenLastCalledWith("ssh -p 2222 deploy@10.0.0.5");
  // Those of the file are only read.
  expect(screen.queryByLabelText("Delete staging")).toBeNull();

  type("Find a server", "stag");
  expect(screen.queryByRole("button", { name: /^Web/ })).toBeNull();
  fireEvent.keyDown(screen.getByLabelText("Find a server"), { key: "Enter" });
  expect(onConnect).toHaveBeenLastCalledWith("ssh staging");
});

it("adds, changes and deletes a server, and says why one is refused", async () => {
  vi.mocked(commands.sshHosts).mockResolvedValue([]);
  vi.mocked(commands.settingsUpdate).mockResolvedValue(1);
  show([own]);
  screen.getByRole("button", { name: "Add server" }).click();
  flush();
  type("Address", "root@example.com:70000");
  screen.getByRole("button", { name: "Save" }).click();
  expect((await screen.findByRole("alert")).textContent).toContain("65535");
  expect(commands.settingsUpdate).not.toHaveBeenCalled();
  type("Address", "root@example.com:2200");
  screen.getByRole("button", { name: "Save" }).click();
  await vi.waitFor(() =>
    expect(commands.settingsUpdate).toHaveBeenCalledWith(
      {
        sshServers: [
          own,
          {
            id: expect.any(String),
            name: "example.com",
            host: "example.com",
            user: "root",
            port: 2200,
          },
        ],
      },
      null,
    ),
  );
  (await screen.findByLabelText("Edit Web")).click();
  flush();
  type("Name", "Shop");
  vi.mocked(commands.settingsUpdate).mockRejectedValueOnce({
    sshServers: "Not that name",
  });
  screen.getByRole("button", { name: "Save" }).click();
  await screen.findByText("Not that name");
  screen.getByRole("button", { name: "Save" }).click();
  (await screen.findByLabelText("Delete Web")).click();
  expect(commands.settingsUpdate).toHaveBeenLastCalledWith(
    { sshServers: [] },
    null,
  );
  expect(commands.settingsUpdate).toHaveBeenCalledWith(
    { sshServers: [{ ...own, name: "Shop" }] },
    null,
  );
  (await screen.findByRole("button", { name: "Undo" })).click();
  expect(commands.settingsUpdate).toHaveBeenLastCalledWith(
    { sshServers: [own] },
    null,
  );

  // A pasted address says more than the fields left from before.
  screen.getByLabelText("Edit Web").click();
  flush();
  type("Address", "admin@10.0.0.6:22");
  screen.getByRole("button", { name: "Save" }).click();
  expect(commands.settingsUpdate).toHaveBeenLastCalledWith(
    { sshServers: [{ ...own, host: "10.0.0.6", user: "admin", port: 22 }] },
    null,
  );
});

it("brings back every deleted server, the last one first", async () => {
  const { names } = showLive("A", "B", "C");
  press(await screen.findByLabelText("Delete A"));
  await vi.waitFor(() => expect(names()).toEqual(["B", "C"]));
  press(await screen.findByLabelText("Delete B"));
  await vi.waitFor(() => expect(names()).toEqual(["C"]));
  // A form in between does not take the chance away.
  press(screen.getByRole("button", { name: "Add server" }));
  press(screen.getByRole("button", { name: "Back" }));
  press(await screen.findByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(names()).toEqual(["B", "C"]));
  press(await screen.findByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(names()).toEqual(["A", "B", "C"]));
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
});

it("keeps the keyboard on Undo after a delete, away from the search", async () => {
  const { names, onConnect } = showLive("A", "B");
  press(await screen.findByLabelText("Delete A"));
  const undo = await screen.findByRole("button", { name: "Undo" });
  expect(document.activeElement).toBe(undo);
  await vi.waitFor(() => expect(names()).toEqual(["B"]));
  press(undo);
  await vi.waitFor(() => expect(names()).toEqual(["A", "B"]));
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Add server" }),
  );
  expect(onConnect).not.toHaveBeenCalled();

  // When it cannot be deleted, it stays and so does the keyboard.
  vi.mocked(commands.settingsUpdate).mockRejectedValueOnce("Disk full");
  const bin = screen.getByLabelText("Delete A");
  press(bin);
  await screen.findByText("Disk full");
  flush();
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  expect(document.activeElement).toBe(bin);
});

it("keeps what was typed through Escape and a press beside the form", async () => {
  const { onDismiss } = showLive("A");
  press(await screen.findByRole("button", { name: "Add server" }));
  type("Address", "root@example.com");
  type("Port", "22x");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const beside = document.querySelector('[data-slot="dialog-overlay"]');
  fireEvent.pointerDown(beside as Element, { button: 0, pointerType: "mouse" });
  fireEvent.keyDown(screen.getByLabelText("Address"), { key: "Escape" });
  flush();
  expect(onDismiss).not.toHaveBeenCalled();
  press(screen.getByLabelText("Edit A"));
  expect(value("Address")).toBe("10.0.0.5");
  press(screen.getByRole("button", { name: "Back" }));
  press(screen.getByRole("button", { name: "Add server" }));
  expect(value("Address")).toBe("root@example.com");
  expect(value("Port")).toBe("22x");
  // Going back is a choice, and leaves the form as it was.
  press(screen.getByRole("button", { name: "Back" }));
  press(screen.getByRole("button", { name: "Add server" }));
  expect(value("Address")).toBe("");
  press(screen.getByRole("button", { name: "Back" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(onDismiss).toHaveBeenCalledOnce();
});

it("says what is missing and goes to the field to correct", async () => {
  showLive("A");
  press(await screen.findByRole("button", { name: "Add server" }));
  type("Name", "Shop");
  const save = () => press(screen.getByRole("button", { name: "Save" }));
  save();
  expect(screen.getByRole("alert").textContent).toBe(
    "Type the address of the server.",
  );
  expect(document.activeElement).toBe(screen.getByLabelText("Address"));
  type("Address", "example.com");
  type("Port", "0");
  save();
  expect(screen.getByRole("alert").textContent).toContain("65535");
  expect(document.activeElement).toBe(screen.getByLabelText("Port"));
  type("Address", "example.com:0");
  save();
  expect(document.activeElement).toBe(screen.getByLabelText("Address"));
  expect(value("Name")).toBe("Shop");
  expect(commands.settingsUpdate).not.toHaveBeenCalled();
});

it("lets a name that is the address change with it", async () => {
  const { names } = showLive("10.0.0.5", "Web");
  const move = async (name: string, address: string) => {
    press(await screen.findByLabelText(`Edit ${name}`));
    type("Address", address);
    press(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Add server" });
  };
  await move("10.0.0.5", "10.0.0.6");
  await move("Web", "10.0.0.7");
  expect(names()).toEqual(["10.0.0.6", "Web"]);
});

it("uses the ssh of Windows from WSL and understands pasted addresses", () => {
  expect(sshCommand({ host: "web" }, { kind: "wsl", distro: "Ubuntu" })).toBe(
    "ssh.exe web",
  );
  expect(readAddress(" ssh me@host.com:22 ")).toEqual({
    host: "host.com",
    user: "me",
    port: "22",
  });
  expect(readAddress("fe80::1").host).toBe("fe80::1");
  expect(readAddress("[fe80::1]:22")).toMatchObject({
    host: "fe80::1",
    port: "22",
  });
});
