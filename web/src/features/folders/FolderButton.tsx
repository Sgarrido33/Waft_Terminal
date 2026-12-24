import type { WorkspaceEnv } from "@/core/commands";
import { Popover } from "@/ui/Popover";
import { type Element, lazy, Loading } from "solid-js";

const FolderPanel = lazy(() => import("./FolderPanel"), {
  export: "FolderPanel",
});

export type FolderTarget = {
  home: string | null;
  showHidden?: boolean;
  environment?: WorkspaceEnv | null;
  onCd(path: string): void;
};

/** The current folder as a button that opens the other folders. */
export function FolderButton(
  props: FolderTarget & {
    path: string;
    class: string;
    title?: string;
    /** For the keyboard shortcut. */
    register?(button: HTMLButtonElement): void;
    children: Element;
  },
) {
  return (
    <Popover
      label="Go to folder"
      side="top"
      class="w-80 gap-0 rounded-2xl p-2"
      trigger={(trigger) => (
        <button
          type="button"
          ref={(button) => props.register?.(button)}
          title={props.title}
          aria-haspopup="dialog"
          aria-expanded={trigger.open() ? "true" : "false"}
          aria-controls={trigger.open() ? trigger.id : undefined}
          class={props.class}
          onClick={trigger.toggle}
        >
          {props.children}
        </button>
      )}
    >
      {(close) => (
        <Loading>
          <FolderPanel
            cwd={props.path}
            home={props.home}
            showHidden={props.showHidden}
            environment={props.environment}
            onGo={(path) => {
              close();
              props.onCd(path);
            }}
          />
        </Loading>
      )}
    </Popover>
  );
}
