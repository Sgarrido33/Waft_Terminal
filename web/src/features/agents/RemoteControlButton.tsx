import type { Agent_Serialize } from "@/core/commands";
import { Icon } from "@/ui/Icon";
import { SmartPhone01Icon } from "@hugeicons/core-free-icons";

/** A question on screen would take the keys as its answer. */
const ready = ({ state, waitingReason }: Agent_Serialize) =>
  state === "idle" ||
  state === "done" ||
  state === "working" ||
  (state === "needs-input" && waitingReason === "idle");

/** Turns on Remote Control in the Claude session on screen. */
export default function RemoteControlButton(props: {
  session: Agent_Serialize;
  onPress(): void;
}) {
  return (
    <button
      type="button"
      disabled={!ready(props.session)}
      class="flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
      title="Continue this session on your phone. Types /remote-control in Claude."
      onClick={() => props.onPress()}
    >
      <Icon icon={SmartPhone01Icon} size={13} strokeWidth={1.75} />
      Phone
    </button>
  );
}
