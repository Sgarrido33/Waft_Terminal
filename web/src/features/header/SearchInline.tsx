import type { SearchResults, SearchTarget } from "@/core/searchTarget";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/Icon";
import { Input } from "@/ui/input";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import {
  createEffect,
  createSignal,
  createUniqueId,
  onSettled,
  Show,
} from "solid-js";

const PLACES = {
  terminal: {
    label: "Find in terminal",
    hint: "Finds text in the terminal on screen, also in what scrolled away.",
  },
  editor: {
    label: "Find in file",
    hint: "Finds text in the file on screen.",
  },
  "git-history": {
    label: "Search commits",
    hint: "Finds commits by message, author or number.",
  },
};
const CHECK_MS = 200;

export function SearchInline(props: {
  target?: SearchTarget | null;
  compact: boolean;
  shortcut?: string;
  /** Opens what looks for files and commands. */
  paletteShortcut?: string;
  registerFocus?: (focus: (() => void) | undefined) => void;
}) {
  const [query, setQuery] = createSignal("");
  const [open, setOpen] = createSignal(false);
  const expanded = () => !props.compact || open();
  const [focused, setFocused] = createSignal(false);
  const [results, setResults] = createSignal<SearchResults>();
  const place = () => props.target && PLACES[props.target.kind];
  const label = () => place()?.label ?? "Search";
  const tip = () =>
    props.shortcut ? `${label()} (${props.shortcut})` : label();
  const hintId = createUniqueId();
  const missed = () => !!query() && results()?.total === 0;
  // A long history takes a moment, and new output can add to it.
  createEffect(
    () => !!query() && props.target,
    (target) => {
      if (!target) {
        setResults(undefined);
        return;
      }
      const check = () => setResults(target.results?.());
      const timer = setInterval(check, CHECK_MS);
      return () => clearInterval(timer);
    },
  );
  let input: HTMLInputElement | undefined;
  let pendingFocus = false;

  const focus = () => {
    if (expanded()) input?.focus();
    else {
      pendingFocus = true;
      setOpen(true);
    }
  };

  onSettled(() => {
    const register = props.registerFocus;
    register?.(focus);
    return () => {
      register?.(undefined);
      input = undefined;
    };
  });
  createEffect(
    () => props.target,
    (target) => {
      return () => target?.clearQuery();
    },
  );

  const clear = () => {
    setQuery("");
    props.target?.clearQuery();
  };

  return (
    <div
      class="relative h-7 shrink-0 transition-[width] duration-200 ease-out"
      style={{ width: expanded() ? "192px" : "28px" }}
    >
      <Show
        when={expanded()}
        fallback={
          <div class="absolute inset-0 flex items-center justify-end animate-in fade-in-0 duration-150">
            <Button
              variant="ghost"
              size="icon"
              class="size-7 shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={focus}
              disabled={!props.target}
              title={tip()}
              aria-label={label()}
            >
              <Icon icon={Search01Icon} size={15} strokeWidth={1.75} />
            </Button>
          </div>
        }
      >
        <div class="absolute inset-0 animate-in fade-in-0 duration-150">
          <Icon
            icon={Search01Icon}
            size={13}
            strokeWidth={1.75}
            class="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={(element) => {
              input = element;
              if (!pendingFocus) return;
              pendingFocus = false;
              queueMicrotask(() => {
                if (element.isConnected) element.focus();
              });
            }}
            value={query()}
            disabled={!props.target}
            title={
              !props.target
                ? "Nothing to search in this tab"
                : focused()
                  ? undefined
                  : tip()
            }
            placeholder={label()}
            aria-label={label()}
            aria-describedby={focused() ? hintId : undefined}
            class={[
              "h-7 w-full bg-muted/80 pl-7 text-[13px]! placeholder:text-muted-foreground focus-visible:ring-0",
              results()?.total ? "pr-16" : "pr-7",
            ]}
            onFocus={() => setFocused(true)}
            onInput={(event) => {
              const next = event.currentTarget.value;
              setQuery(next);
              props.target?.setQuery(next);
            }}
            onBlur={() => {
              setFocused(false);
              if (props.compact && !query()) setOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.isComposing || event.keyCode === 229) return;
              if (event.key === "Enter") {
                event.preventDefault();
                if (!event.currentTarget.value) return;
                const target = props.target;
                if (event.shiftKey)
                  target?.findPrevious?.(event.currentTarget.value);
                else target?.findNext?.(event.currentTarget.value);
              } else if (event.key === "Escape") {
                event.preventDefault();
                clear();
                if (props.compact) setOpen(false);
                props.target?.focus();
              }
            }}
          />
          <Show when={query() && results()?.total ? results() : undefined}>
            {(results) => (
              <span
                role="status"
                class="pointer-events-none absolute top-1/2 right-7 max-w-9 -translate-y-1/2 truncate text-[11px] tabular-nums text-muted-foreground"
              >
                {results().current}/{results().total}
              </span>
            )}
          </Show>
          <Show when={focused() && (!query() || missed()) && place()}>
            {(place) => (
              <div
                id={hintId}
                role="status"
                class="pointer-events-none absolute top-full right-0 z-50 mt-1.5 w-64 rounded-lg border border-border bg-popover px-3 py-2 text-[12px] leading-relaxed text-popover-foreground shadow-md"
              >
                <Show
                  when={!missed()}
                  fallback={
                    <p class="wrap-anywhere">No matches for "{query()}".</p>
                  }
                >
                  <p>{place().hint}</p>
                  <Show when={props.target?.findNext}>
                    <p class="text-muted-foreground">
                      Enter: next. Shift+Enter: previous. Esc: close.
                    </p>
                  </Show>
                  <Show when={props.paletteShortcut}>
                    <p class="text-muted-foreground">
                      For files and commands, press {props.paletteShortcut}.
                    </p>
                  </Show>
                </Show>
              </div>
            )}
          </Show>
          <Show when={query()}>
            <button
              type="button"
              onClick={() => {
                clear();
                input?.focus();
              }}
              class="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50 hover:bg-accent hover:text-foreground"
              aria-label="Clear search"
            >
              <Icon icon={Cancel01Icon} size={11} strokeWidth={2} />
            </button>
          </Show>
        </div>
      </Show>
    </div>
  );
}
