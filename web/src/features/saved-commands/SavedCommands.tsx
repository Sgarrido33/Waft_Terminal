import { commands, type SavedCommand } from "@/core/commands";
import { errorText } from "@/core/errorText";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { createRemovals, EntryRow, Removed } from "@/ui/EntryRow";
import { Input } from "@/ui/input";
import { Textarea } from "@/ui/textarea";
import { createSignal, createUniqueId, For, Show } from "solid-js";
import { usualName } from "./parts";

type Draft = { id: string; saved?: SavedCommand; typed?: FormData };

/** What was typed before Escape, or else what is saved. */
const start = ({ saved, typed }: Draft, name: "command" | "name") => {
  if (typed) return String(typed.get(name) ?? "");
  // A name that is the command was not chosen, so it changes with it.
  if (name === "name" && saved?.name === usualName(saved?.command ?? ""))
    return "";
  return saved?.[name] ?? "";
};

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
  let formElement: HTMLFormElement | undefined;
  /** What Escape left in a form, by the id of its command. */
  const unsaved = new Map<string | undefined, Draft>();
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
  const edit = (saved?: SavedCommand) => {
    setError("");
    setDraft(
      unsaved.get(saved?.id) ?? {
        id: saved?.id ?? crypto.randomUUID(),
        saved,
      },
    );
  };
  /** Escape is often a slip, so it keeps what was typed. */
  const leave = (typed?: FormData) => {
    const current = draft();
    if (typed && current) unsaved.set(current.saved?.id, { ...current, typed });
    else unsaved.delete(current?.saved?.id);
    setError("");
    setDraft(undefined);
  };
  async function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const current = draft();
    if (!current) return;
    const form = new FormData(event.currentTarget);
    const command = String(form.get("command") ?? "").trim();
    if (!command) {
      setError("Type a command or a prompt.");
      formElement?.querySelector("textarea")?.focus();
      return;
    }
    const item: SavedCommand = {
      id: current.id,
      name: String(form.get("name") ?? "").trim() || usualName(command),
      command,
    };
    const next = props.saved.some(({ id }) => id === item.id)
      ? props.saved.map((old) => (old.id === item.id ? item : old))
      : [...props.saved, item];
    if (await store(next)) leave();
  }

  return (
    <Dialog
      title="Saved commands"
      description={
        !draft() && props.saved.length
          ? "Choose one to put it at the prompt. Nothing runs until you press Enter."
          : undefined
      }
      onDismiss={props.onDismiss}
      keepOpenOutside={!!draft()}
      onEscapeKeyDown={(event) => {
        if (!draft()) return;
        event.preventDefault();
        if (!event.isComposing) leave(new FormData(formElement));
      }}
    >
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
                      onEdit={() => edit(item)}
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
                onClick={() => edit()}
              >
                New command
              </Button>
            </div>
          </div>
        }
      >
        {(opened) => (
          <form
            ref={(element: HTMLFormElement) => {
              formElement = element;
            }}
            class="flex min-w-0 flex-col gap-3"
            onSubmit={save}
          >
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
                value={start(opened, "command")}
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
                value={start(opened, "name")}
                autocomplete="off"
              />
            </div>
            <p role="alert" class="text-xs text-destructive empty:hidden">
              {error()}
            </p>
            <div class="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => leave()}>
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
