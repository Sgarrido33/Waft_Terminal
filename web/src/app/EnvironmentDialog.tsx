import type { WorkspaceEnv } from "@/core/commands";
import { Button } from "@/ui/button";
import { AlertDialog } from "@/ui/dialog";

/** Another system cannot take over running shells, so the tabs start again. */
export function EnvironmentDialog(props: {
  environment: WorkspaceEnv;
  tabs: number;
  onConfirm(): void;
  onCancel(): void;
}) {
  const name = () =>
    props.environment.kind === "wsl"
      ? `WSL (${props.environment.distro})`
      : "Windows";
  return (
    <AlertDialog
      title={`Switch this space to ${name()}?`}
      description={`${
        props.tabs === 1
          ? "Its tab closes and what runs in it stops."
          : `Its ${props.tabs} tabs close and what runs in them stops.`
      } Other spaces are not affected. To keep these tabs, create a new space and switch there.`}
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
        <Button variant="destructive" onClick={() => props.onConfirm()}>
          Close tabs and switch
        </Button>
      </div>
    </AlertDialog>
  );
}
