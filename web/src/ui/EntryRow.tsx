import { Button } from "@/ui/button";
import { Icon } from "@/ui/Icon";
import { Delete02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { Show } from "solid-js";

/** Says what was taken out of the list, with a way to bring it back. */
export function Removed(props: { name: string; onUndo(): void }) {
  return (
    <p
      role="status"
      class="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"
    >
      <span class="truncate">Deleted {props.name}</span>
      <Button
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
