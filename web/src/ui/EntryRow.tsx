import { Button } from "@/ui/button";
import { Icon } from "@/ui/Icon";
import { Delete02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { createSignal, flush, Show } from "solid-js";

type Removal<T> = { item: T; at: number };

/**
 * Deletes entries of a list and brings them back, the last one first. The
 * keyboard goes to Undo before the entry leaves. The dialog would put it where
 * the next Enter uses another entry.
 */
export function createRemovals<T extends { id: string; name: string }>(
  items: () => readonly T[],
  store: (items: T[]) => Promise<boolean>,
  /** Takes the keyboard when nothing is left to undo. */
  next: () => HTMLElement | undefined,
) {
  const [removed, setRemoved] = createSignal<readonly Removal<T>[]>([]);
  let undo: HTMLElement | undefined;
  const without = (item: T) => items().filter(({ id }) => id !== item.id);
  const forget = (removal: Removal<T>) =>
    setRemoved((all) => all.filter((other) => other !== removal));
  return {
    last: () => removed().at(-1),
    undoButton(element: HTMLElement) {
      undo = element;
    },
    async remove(item: T) {
      if (removed().some((other) => other.item.id === item.id)) return;
      const at = items().findIndex(({ id }) => id === item.id);
      const removal = { item, at };
      const pressed = document.activeElement;
      setRemoved((all) => [...all, removal]);
      flush();
      undo?.focus();
      if (await store(without(item))) return;
      forget(removal);
      if (pressed instanceof HTMLElement) pressed.focus();
    },
    async restore(removal: Removal<T>) {
      const { item, at } = removal;
      forget(removal);
      flush();
      if (!removed().length) next()?.focus();
      const rest = without(item);
      if (!(await store([...rest.slice(0, at), item, ...rest.slice(at)])))
        setRemoved((all) => [...all, removal]);
    },
  };
}

/** Says what was taken out of the list, with a way to bring it back. */
export function Removed(props: {
  name: string;
  button(element: HTMLElement): void;
  onUndo(): void;
}) {
  return (
    <p
      role="status"
      class="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"
    >
      <span class="truncate">Deleted {props.name}</span>
      <Button
        ref={(element: HTMLButtonElement) => props.button(element)}
        type="button"
        variant="ghost"
        size="xs"
        onClick={() => props.onUndo()}
      >
        Undo
      </Button>
    </p>
  );
}

/** One entry of a list the person keeps: use it, change it or take it out. */
export function EntryRow(props: {
  name: string;
  detail: string;
  /** Where it comes from, when it cannot be changed here. */
  note?: string;
  onSelect(): void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  return (
    <li class="group/entry flex min-w-0 items-center gap-1 rounded-xl pr-1 hover:bg-accent/60">
      <button
        type="button"
        class="flex min-w-0 flex-1 flex-col rounded-xl px-3 py-2 text-left outline-none focus-visible:bg-accent"
        onClick={() => props.onSelect()}
      >
        <span class="w-full truncate text-sm font-medium">{props.name}</span>
        <span class="w-full truncate font-mono text-[11.5px] text-muted-foreground">
          {props.detail}
        </span>
      </button>
      <Show when={props.note}>
        <span class="shrink-0 px-2 text-[11px] text-muted-foreground">
          {props.note}
        </span>
      </Show>
      <Show when={props.onEdit}>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          class="text-muted-foreground"
          aria-label={`Edit ${props.name}`}
          onClick={() => props.onEdit?.()}
        >
          <Icon icon={PencilEdit02Icon} strokeWidth={1.75} />
        </Button>
      </Show>
      <Show when={props.onDelete}>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          class="text-muted-foreground"
          aria-label={`Delete ${props.name}`}
          onClick={() => props.onDelete?.()}
        >
          <Icon icon={Delete02Icon} strokeWidth={1.75} />
        </Button>
      </Show>
    </li>
  );
}
