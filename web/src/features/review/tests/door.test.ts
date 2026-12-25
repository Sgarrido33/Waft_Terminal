import type { AgentEntity_Serialize, Tab_Serialize } from "@/core/commands";
import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, expect, it, vi } from "vitest";
import { reviewDoor } from "../door";
import { closeReview, openReview, reviewTarget } from "../open";

afterEach(() => {
  closeReview();
  flush();
});

const tab = (id: number, kind = "terminal") => ({ id, kind }) as Tab_Serialize;
const entity = (ptyId: number, state: string, cwd = "/a", title = "") =>
  ({
    ptyId,
    leafId: ptyId + 100,
    tabId: 1,
    title,
    session: { ptyId, agent: "claude", state, cwd, startedAt: ptyId },
  }) as AgentEntity_Serialize;

function setup() {
  const [active, setActive] = createSignal(tab(1));
  const [folder, setFolder] = createSignal<string | null>("/a");
  const [agents, setAgents] = createSignal<
    Record<string, AgentEntity_Serialize>
  >({});
  const pasteText = vi.fn(() => true);
  const elsewhere = vi.fn(() => true);
  const show = vi.fn(async () => ({ pasteText: elsewhere }));
  const rootOf = vi.fn(async (path: string) =>
    path === "/none" ? null : path.slice(0, 2),
  );
  const [door, dispose] = createRoot((dispose) => [
    reviewDoor({
      folder,
      tab: active,
      pane: () => ({ ptyId: 7, pasteText }),
      agents,
      tabs: () => [tab(1)],
      rootOf,
      show,
    }),
    dispose,
  ]);
  flush();
  return {
    door,
    dispose,
    setActive,
    setFolder,
    setAgents,
    elsewhere,
    show,
    rootOf,
  };
}

it("follows when an agent works in the terminal on screen", () => {
  const { door, dispose, setAgents } = setup();
  door.open();
  flush();
  expect(reviewTarget()).toMatchObject({ folder: "/a", follow: false });
  setAgents({ 7: entity(7, "working") });
  flush();
  door.open();
  flush();
  expect(reviewTarget()?.follow).toBe(true);
  dispose();
});

it("goes with the terminal, but stays while a file is on screen", () => {
  const { door, dispose, setActive, setFolder } = setup();
  door.open();
  setActive(tab(2, "editor"));
  setFolder("/b");
  flush();
  expect(reviewTarget()?.folder).toBe("/a");
  setActive(tab(3));
  flush();
  expect(reviewTarget()).toMatchObject({ folder: "/b", focus: false });
  dispose();
});

it("keeps a worker's checkout until another terminal comes to the front", () => {
  const { dispose, setActive, setFolder } = setup();
  openReview({ folder: "/worker", agent: { key: "w", name: "Run tests" } });
  setFolder("/a/src");
  flush();
  expect(reviewTarget()?.folder).toBe("/worker");
  setActive(tab(2));
  flush();
  expect(reviewTarget()).toMatchObject({ folder: "/a/src" });
  expect(reviewTarget()?.agent).toBeUndefined();
  dispose();
});

it("offers the agent of the terminal, and says when it asks something", () => {
  const { door, dispose, setAgents } = setup();
  expect(door.agents()).toEqual([]);
  setAgents({ 7: entity(7, "needs-approval") });
  flush();
  expect(door.agents()).toMatchObject([{ name: "Claude", asking: true }]);
  setAgents({ 7: entity(7, "exited") });
  flush();
  expect(door.agents()).toEqual([]);
  dispose();
});

it("keeps a pull request open when another terminal comes on screen", () => {
  const { dispose, setActive, setFolder } = setup();
  const item = {
    repo: { host: "github.com", owner: "ada", name: "harbor" },
    number: 7,
  };
  openReview({ folder: "/a", item });
  flush();
  setActive(tab(3));
  setFolder("/b");
  flush();
  expect(reviewTarget()).toMatchObject({ folder: "/b", item });
  dispose();
});

it("finds the agents of the checkout in other terminals", async () => {
  const { door, dispose, setAgents, show, elsewhere, rootOf } = setup();
  setAgents({
    8: entity(8, "working", "/a/src", "✳ Fix login"),
    9: entity(9, "idle", "/b"),
    10: entity(10, "exited", "/a"),
    11: entity(11, "idle", "/none"),
  });
  flush();
  expect(rootOf).not.toHaveBeenCalled();
  door.open();
  flush();
  await vi.waitFor(() =>
    expect(door.agents()).toMatchObject([{ id: 8, title: "Fix login" }]),
  );
  const { length } = rootOf.mock.calls;
  setAgents({ 8: entity(8, "idle", "/a/src", "Fix login") });
  flush();
  await expect(door.agents()[0].paste("text")).resolves.toBe(true);
  expect(show).toHaveBeenCalledWith(1, 108, 8);
  expect(elsewhere).toHaveBeenCalledWith("text");
  setAgents({ 7: entity(7, "idle"), 8: entity(8, "idle", "/a/src") });
  flush();
  expect(door.agents()).toMatchObject([{ id: 7 }]);
  expect(rootOf.mock.calls.length).toBeLessThanOrEqual(length + 2);
  dispose();
});

it("does not paste into an agent that began to ask something", async () => {
  const { door, dispose, setAgents, show, elsewhere } = setup();
  setAgents({ 8: entity(8, "working") });
  door.open();
  flush();
  await vi.waitFor(() => expect(door.agents()).toHaveLength(1));
  show.mockImplementationOnce(async () => {
    setAgents({ 8: entity(8, "needs-approval") });
    flush();
    return { pasteText: elsewhere };
  });
  await expect(door.agents()[0].paste("text")).resolves.toBe(false);
  expect(elsewhere).not.toHaveBeenCalled();
  dispose();
});
