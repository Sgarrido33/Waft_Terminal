import type { Agent_Serialize } from "@/core/commands";
import RemoteControlButton from "@/features/agents/RemoteControlButton";
import { cleanup, render } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, expect, it, vi } from "vitest";

afterEach(cleanup);

it("does not type while a question would take the keys as its answer", () => {
  const [session, setSession] = createSignal({
    state: "working",
  } as Agent_Serialize);
  const onPress = vi.fn();
  const view = render(() => (
    <RemoteControlButton session={session()} onPress={onPress} />
  ));
  const button = view.getByRole("button", { name: "Phone" });
  button.click();
  expect(onPress).toHaveBeenCalledOnce();
  setSession({
    state: "needs-input",
    waitingReason: "permission",
  } as Agent_Serialize);
  flush();
  expect((button as HTMLButtonElement).disabled).toBe(true);
  setSession({
    state: "needs-input",
    waitingReason: "idle",
  } as Agent_Serialize);
  flush();
  expect((button as HTMLButtonElement).disabled).toBe(false);
});
