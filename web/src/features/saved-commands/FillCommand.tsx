import type { SavedCommand } from "@/core/commands";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { Input } from "@/ui/input";
import { createSignal, createUniqueId, For, untrack } from "solid-js";
import { commandParts, fillCommand } from "./parts";

/** Asks for the parts of a saved command that change. */
export default function FillCommand(props: {
  command: SavedCommand;
  onInsert(text: string): void;
  onDismiss(): void;
}) {
  const { name, command } = untrack(() => props.command);
  const parts = commandParts(command);
  const [values, setValues] = createSignal<Readonly<Record<string, string>>>(
    Object.fromEntries(parts.map(({ name, usual }) => [name, usual])),
  );
  const id = createUniqueId();
  let first: HTMLInputElement | undefined;
  return (
    <Dialog
      title={name}
      onDismiss={props.onDismiss}
      initialFocus={() => {
        first?.select();
        return first;
      }}
    >
      <form
        // As tall as the window at most, so the buttons are always there.
        class="flex max-h-[calc(100vh-8rem)] min-w-0 flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          props.onInsert(fillCommand(command, values()));
        }}
      >
        <div class="-m-1 flex min-h-0 flex-col gap-3 overflow-y-auto p-1">
          <For each={parts}>
            {(part, index) => (
              <div class="flex shrink-0 flex-col gap-1.5">
                <label
                  for={`${id}-${part.name}`}
                  class="text-xs text-muted-foreground"
                >
                  {part.name}
                </label>
                <Input
                  id={`${id}-${part.name}`}
                  ref={(element: HTMLInputElement) => {
                    if (index() === 0) first = element;
                  }}
                  class="font-mono"
                  value={part.usual}
                  spellcheck={false}
                  autocomplete="off"
                  onInput={(event) => {
                    const { value } = event.currentTarget;
                    setValues((current) => ({
                      ...current,
                      [part.name]: value,
                    }));
                  }}
                />
              </div>
            )}
          </For>
          <pre
            role="status"
            aria-label="Command"
            class="max-h-40 shrink-0 overflow-auto rounded-xl bg-muted/50 px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap"
          >
            {fillCommand(command, values())}
          </pre>
        </div>
        <div class="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={props.onDismiss}>
            Cancel
          </Button>
          <Button type="submit">Insert</Button>
        </div>
      </form>
    </Dialog>
  );
}
