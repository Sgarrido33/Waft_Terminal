import { FolderIcon } from "@/ui/FileIcon";
import { createSignal, For, Show } from "solid-js";

const FOLDERS = [
  { name: "harbor", says: ["12 files, 3 changed", "On branch main"] },
  { name: "lantern", says: ["8 files, nothing changed", "On branch docs"] },
  { name: "tidepool", says: ["31 files, 1 changed", "On branch fix/login"] },
];

/** Every command is a block, and folders are picked instead of typed. */
export function TerminalScene() {
  const [visited, setVisited] = createSignal<readonly number[]>([0]);
  const here = () => FOLDERS[visited().at(-1) ?? 0];
  return (
    <div class="wl-terminal">
      <div class="wl-blocks" role="log" aria-label="Terminal">
        <For each={visited().slice(-3)}>
          {(at) => (
            <div>
              <small>~/{FOLDERS[at].name}</small>
              <b>git status --short --branch</b>
              <For each={FOLDERS[at].says}>{(line) => <span>{line}</span>}</For>
            </div>
          )}
        </For>
      </div>
      <div class="wl-folders" role="group" aria-label="Go to folder">
        <For each={FOLDERS}>
          {(folder, index) => (
            <button
              type="button"
              aria-pressed={here() === folder ? "true" : "false"}
              onClick={() => {
                if (here() !== folder) setVisited((all) => [...all, index()]);
              }}
            >
              <FolderIcon name={folder.name} class="size-4" />
              {folder.name}
            </button>
          )}
        </For>
        <Show when={visited().length === 1}>
          <small>Press a folder</small>
        </Show>
      </div>
    </div>
  );
}
