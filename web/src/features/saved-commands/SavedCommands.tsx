import { commands, type SavedCommand } from "@/core/commands";
import { errorText } from "@/core/errorText";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { createRemovals, EntryRow, Removed } from "@/ui/EntryRow";
import { Input } from "@/ui/input";
import { Textarea } from "@/ui/textarea";
import { createSignal, createUniqueId, For, Show } from "solid-js";
import { usualName } from "./parts";

type Draft = { id: string; saved?: SavedCommand };

/** The commands the person keeps. A press puts one at the prompt. */
export default function SavedCommands(props: {
  saved: readonly SavedCommand[];
  onUse(command: SavedCommand): void;
  onDismiss(): void;
}) {
  const textId = createUniqueId();
  const nameId = createUniqueId();
  const [draft, setDraft] = createSignal<Draft>();
  const [error, setError] = createSignal("");
  let create: HTMLButtonElement | undefined;
  const store = async (savedCommands: SavedCommand[]) => {
    setError("");
    try {
      await commands.settingsUpdate({ savedCommands }, null);
      return true;
    } catch (reason) {
      setError(errorText(reason));
      return false;
    }
  };
  const removals = createRemovals(
    () => props.saved,
    store,
    () => create,
  );
  const show = (next?: Draft) => {
    setError("");
    setDraft(next);
  };
  async function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const current = draft();
    if (!current) return;
    const form = new FormData(event.currentTarget);
    const command = String(form.get("command") ?? "").trim();
    const item: SavedCommand = {
      id: current.id,
      name: String(form.get("name") ?? "").trim() || usualName(command),
      command,
    };
    const next = props.saved.some(({ id }) => id === item.id)
      ? props.saved.map((old) => (old.id === item.id ? item : old))
      : [...props.saved, item];
    if (await store(next)) show();
  }

  return (
    <Dialog title="Saved commands" onDismiss={props.onDismiss}>
      <Show
        when={draft()}
        keyed
        fallback={
          <div class="flex min-w-0 flex-col gap-3">
            <Show
              when={props.saved.length}
              fallback={
                <p class="text-sm text-muted-foreground">
                  Keep commands or prompts you use often. Any of them is then a
                  few letters away in the command palette.
                </p>
              }
            >
              <ul class="-mx-1 flex max-h-[50vh] flex-col overflow-y-auto">
                <For each={props.saved}>
                  {(item) => (
                    <EntryRow
                      name={item.name}
                      detail={item.command}
                      onSelect={() => props.onUse(item)}
                      onEdit={() => show({ id: item.id, saved: item })}
                      onDelete={() => void removals.remove(item)}
                    />
                  )}
                </For>
              </ul>
            </Show>
            <Show when={removals.last()}>
              {(last) => (
                <Removed
                  name={last().item.name}
                  button={removals.undoButton}
                  onUndo={() => void removals.restore(last())}
                />
              )}
            </Show>
            <p role="alert" class="text-xs text-destructive empty:hidden">
              {error()}
            </p>
            <div class="flex justify-end">
              <Button
                ref={(element: HTMLButtonElement) => {
                  create = element;
                }}
                variant={props.saved.length ? "outline" : "default"}
                onClick={() => show({ id: crypto.randomUUID() })}
              >
                New command
              </Button>
            </div>
          </div>
        }
      >
        {({ saved }) => (
          <form class="flex min-w-0 flex-col gap-3" onSubmit={save}>
            <div class="flex flex-col gap-1.5">
              <label for={textId} class="text-xs text-muted-foreground">
                Command or prompt
              </label>
              <Textarea
                id={textId}
                ref={(element: HTMLTextAreaElement) =>
                  queueMicrotask(() => element.focus())
                }
                name="command"
                class="max-h-60 font-mono"
                placeholder="git checkout {{branch:main}}"
                value={saved?.command ?? ""}
                spellcheck={false}
              />
            </div>
            <p class="text-xs text-muted-foreground">
              Write {"{{name}}"} where something changes each time, or{" "}
              {"{{name:value}}"} to suggest a value.
            </p>
            <div class="flex flex-col gap-1.5">
              <label for={nameId} class="text-xs text-muted-foreground">
                Name
              </label>
              <Input
                id={nameId}
                name="name"
                placeholder="Same as the command"
                value={saved?.name ?? ""}
                autocomplete="off"
              />
            </div>
            <p role="alert" class="text-xs text-destructive empty:hidden">
              {error()}
            </p>
            <div class="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => show()}>
                Back
              </Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        )}
      </Show>
    </Dialog>
  );
}
