import { commands, type WorkspaceEnv } from "@/core/commands";
import { homeRelativePath } from "@/core/homeRelativePath";
import { IS_WINDOWS } from "@/core/platform";
import { Icon } from "@/ui/Icon";
import { Input } from "@/ui/input";
import {
  ArrowRight01Icon,
  ArrowUp01Icon,
  Folder01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onSettled,
  Show,
  untrack,
} from "solid-js";
import { join, matching, nameOf, parentOf, readQuery, tidy } from "./browse";

/** A folder can hold thousands of others. Typing narrows them down. */
const SHOWN = 200;
/** Stands for the list of disks, above every root. */
const DISKS = "";

type Row = {
  kind: "here" | "up" | "folder";
  label: string;
  path: string;
};

/**
 * Moves the terminal to another folder without typing `cd`: type to filter or
 * write a path, look inside folders, and go to one.
 */
export function FolderPanel(props: {
  cwd: string;
  home: string | null;
  showHidden?: boolean;
  environment?: WorkspaceEnv | null;
  onGo(path: string): void;
}) {
  const id = createUniqueId();
  const start = untrack(() => tidy(props.cwd));
  const local = () => props.environment?.kind !== "wsl";
  const [base, setBase] = createSignal(start);
  const [text, setText] = createSignal("");
  const [active, setActive] = createSignal(0);
  const [found, setFound] = createSignal<{
    dir: string;
    names?: string[];
    error?: string;
  }>();
  let list!: HTMLDivElement;
  let input!: HTMLInputElement;

  const query = createMemo(() =>
    base() === DISKS && !/[/\\~:]/.test(text())
      ? { dir: DISKS, filter: text().trim() }
      : readQuery(text(), base() || start, props.home),
  );
  const dir = createMemo(() => query().dir);
  createEffect(
    () => ({
      dir: dir(),
      hidden: props.showHidden ?? false,
      env: props.environment ?? null,
    }),
    ({ dir, hidden, env }) => {
      let current = true;
      const names =
        dir === DISKS
          ? commands.listDrives()
          : commands.listSubdirs(dir, hidden, env);
      names.then(
        (names) => current && setFound({ dir, names }),
        (error) => current && setFound({ dir, error: String(error) }),
      );
      return () => {
        current = false;
      };
    },
  );

  const matches = createMemo(() =>
    found()?.dir === dir()
      ? matching(found()?.names ?? [], query().filter)
      : [],
  );
  const rows = createMemo<Row[]>(() => {
    const folder = dir();
    const result: Row[] = [];
    if (!query().filter && folder !== DISKS) {
      if (folder !== start)
        result.push({
          kind: "here",
          label: `Go to ${nameOf(folder)}`,
          path: folder,
        });
      const up =
        parentOf(folder) ??
        (IS_WINDOWS && local() && /^[A-Za-z]:/.test(folder)
          ? DISKS
          : undefined);
      if (up !== undefined)
        result.push({
          kind: "up",
          label: up === DISKS ? "All disks" : nameOf(up),
          path: up,
        });
    }
    for (const name of matches().slice(0, SHOWN))
      result.push({
        kind: "folder",
        label: name,
        path: folder === DISKS ? tidy(name) : join(folder, name),
      });
    return result;
  });
  // The first folder is the likely choice, not the way back up.
  const first = () => {
    const at = rows().findIndex((row) => row.kind === "folder");
    return rows()[0]?.kind === "here" || at < 0 ? 0 : at;
  };
  createEffect(
    () => [rows(), first()] as const,
    ([, at]) => {
      setActive(at);
    },
  );
  createEffect(
    () => active(),
    (at) => {
      list
        .querySelector(`[data-row="${at}"]`)
        ?.scrollIntoView?.({ block: "nearest" });
    },
  );

  // It arrives after the popover, so the popover cannot focus it.
  onSettled(() => input.focus({ preventScroll: true }));

  const look = (path: string) => {
    setBase(path);
    setText("");
    input.focus({ preventScroll: true });
  };
  const pick = (row: Row | undefined) => {
    if (!row) return;
    if (row.path === DISKS) look(DISKS);
    else props.onGo(row.path);
  };
  const up = () => {
    const row = rows().find((row) => row.kind === "up");
    if (row) look(row.path);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    const row = rows()[active()];
    const atEnd = input.selectionStart === input.value.length;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        const count = rows().length;
        const step = event.key === "ArrowDown" ? 1 : -1;
        if (count) setActive((active() + step + count) % count);
        break;
      }
      case "Enter":
        pick(row);
        break;
      case "Tab":
        if (event.shiftKey) up();
        else if (row && row.kind !== "here") look(row.path);
        break;
      case "ArrowRight":
        if (!atEnd || row?.kind !== "folder") return;
        look(row.path);
        break;
      case "ArrowLeft":
      case "Backspace":
        if (text()) return;
        up();
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  };
  const message = () => {
    if (found()?.dir !== dir()) return "Loading…";
    if (found()?.error) return "This folder cannot be read";
    if (matches().length > SHOWN)
      return `${matches().length - SHOWN} more. Keep typing to narrow them down`;
    if (!matches().length)
      return query().filter ? "No folder with that name" : "No subfolders";
  };

  return (
    <div class="flex min-h-0 flex-col gap-1.5">
      <div
        class="truncate px-2 pt-0.5 text-[11px] text-muted-foreground"
        title={dir()}
      >
        {dir() === DISKS ? "All disks" : homeRelativePath(dir(), props.home)}
      </div>
      <Input
        ref={input}
        class="h-8 text-[13px] md:text-[13px]"
        role="combobox"
        aria-label="Folder"
        aria-expanded="true"
        aria-controls={`${id}-list`}
        aria-activedescendant={rows().length ? `${id}-${active()}` : undefined}
        autocomplete="off"
        spellcheck={false}
        placeholder="Filter, or type a path"
        value={text()}
        onInput={(event) => setText(event.currentTarget.value)}
        onKeyDown={onKeyDown}
      />
      <div
        ref={list}
        id={`${id}-list`}
        role="listbox"
        aria-label="Folders"
        class="flex max-h-72 min-h-0 flex-col overflow-y-auto"
      >
        <For each={rows()}>
          {(row, index) => (
            <div
              role="option"
              tabindex={-1}
              id={`${id}-${index()}`}
              data-row={index()}
              aria-selected={active() === index() ? "true" : "false"}
              class="group flex h-7 shrink-0 cursor-default items-center gap-2 rounded-lg px-2 text-[13px] aria-selected:bg-accent aria-selected:text-accent-foreground"
              onPointerMove={() => {
                if (active() !== index()) setActive(index());
              }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(row)}
              onKeyDown={onKeyDown}
            >
              <Icon
                icon={
                  row.kind === "here"
                    ? Tick02Icon
                    : row.kind === "up"
                      ? ArrowUp01Icon
                      : Folder01Icon
                }
                class="size-3.5 shrink-0 text-muted-foreground"
                strokeWidth={1.75}
              />
              <span class="min-w-0 flex-1 truncate">{row.label}</span>
              <Show when={row.kind === "folder"}>
                <button
                  type="button"
                  tabindex={-1}
                  title="Look inside"
                  aria-label={`Look inside ${row.label}`}
                  class="flex size-5 items-center justify-center rounded-md opacity-0 hover:bg-foreground/10 group-aria-selected:opacity-70"
                  onClick={(event) => {
                    event.stopPropagation();
                    look(row.path);
                  }}
                >
                  <Icon
                    icon={ArrowRight01Icon}
                    class="size-3.5"
                    strokeWidth={2}
                  />
                </button>
              </Show>
            </div>
          )}
        </For>
        <Show when={message()}>
          {(text) => (
            <div
              role="status"
              class="px-2 py-1.5 text-xs text-muted-foreground"
            >
              {text()}
            </div>
          )}
        </Show>
      </div>
    </div>
  );
}
