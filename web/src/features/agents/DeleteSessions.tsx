import { Button } from "@/ui/button";
import { AlertDialog } from "@/ui/dialog";
import { createSignal } from "solid-js";

export type Doomed = {
  keys: string[];
  /** Of the only one. */
  name?: string;
  /** How many the Claude app lists too. */
  inApp: number;
};

/** Says what goes, what stays, and how to take it back. */
export function DeleteSessions(props: {
  sessions: Doomed;
  onConfirm(): Promise<void>;
  onCancel(): void;
}) {
  const [busy, setBusy] = createSignal(false);
  const count = () => props.sessions.keys.length;
  const one = () => count() === 1;
  const app = () => {
    const { inApp } = props.sessions;
    if (!inApp) return "";
    if (one()) return " The Claude app may still list it, but cannot open it.";
    return ` The Claude app may still list ${
      inApp === count() ? "them" : `${inApp} of them`
    }, but cannot open ${inApp === 1 ? "it" : "them"}.`;
  };
  return (
    <AlertDialog
      title={
        one()
          ? `Delete "${props.sessions.name}"?`
          : `Delete ${count()} hidden conversations?`
      }
      description={`${
        one() ? "The conversation goes" : "The conversations go"
      } to the Recycle Bin. Restore ${
        one() ? "it" : "them"
      } there to get ${one() ? "it" : "them"} back. The files in ${
        one() ? "its folder" : "their folders"
      } stay.${app()}`}
      onDismiss={props.onCancel}
    >
      <div class="flex flex-wrap justify-end gap-2">
        <Button
          data-dialog-initial-focus
          variant="ghost"
          onClick={() => props.onCancel()}
        >
          Cancel
        </Button>
        <Button
          variant="destructive"
          disabled={busy()}
          onClick={() => {
            setBusy(true);
            void props.onConfirm();
          }}
        >
          Move to Recycle Bin
        </Button>
      </div>
    </AlertDialog>
  );
}
