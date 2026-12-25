import { FolderButton } from "@/features/folders";
import { commands, type WorkspaceEnv } from "@/core/commands";
import { Icon } from "@/ui/Icon";
import {
  CommandLineIcon,
  Folder01Icon,
  GitBranchIcon,
} from "@hugeicons/core-free-icons";
import { homeRelativePath } from "@/core/homeRelativePath";
import { IS_LINUX, IS_MAC, IS_WINDOWS } from "@/core/platform";
import { dynamic, type JSX } from "@solidjs/web";
import { type Component, createEffect, createSignal, Show } from "solid-js";
import { OsIcon } from "./OsIcon";

const OS = IS_MAC
  ? "macOS"
  : IS_WINDOWS
    ? "Windows"
    : IS_LINUX
      ? "Linux"
      : null;

export { activeTerminalCwd } from "@/core/activeTerminalCwd";

function Chip(props: {
  label?: string;
  title?: string;
  icon?: typeof Folder01Icon;
  children?: JSX.Element;
}) {
  return (
    <div
      title={props.title}
      class={[
        "group inline-flex h-[22px] items-center gap-1.5 rounded-md border text-[11px] leading-none",
        props.label ? "px-2" : "px-1.5",
        "animate-in fade-in-0 zoom-in-95 duration-150 pointer-events-none select-none border-border/40 bg-foreground/[0.03] text-foreground/75",
      ]}
    >
      {props.children}
      <Show when={props.icon}>
        {(icon) => (
          <Icon
            icon={icon()}
            size={11}
            strokeWidth={1.75}
            class="shrink-0 text-foreground/60"
          />
        )}
      </Show>
      <Show when={props.label}>
        <span class="max-w-[12rem] truncate font-medium">{props.label}</span>
      </Show>
    </div>
  );
}

/** The shell prompt of a block tab, with where it runs. */
export function WorkspaceInputBar(props: {
  native: boolean;
  prompt?: Component<{ leafId: number; focused: boolean }>;
  leafId?: number;
  ptyId?: number;
  block: boolean;
  focused: boolean;
  terminal: boolean;
  cwd: string | null;
  home: string | null;
  branch?: string | null;
  environment?: WorkspaceEnv | null;
  showHidden?: boolean;
  onCd(path: string): void;
}) {
  const shellPrompt = () =>
    props.block && props.prompt && props.leafId !== undefined
      ? { Shell: props.prompt, leaf: props.leafId }
      : undefined;
  const [shell, setShell] = createSignal<string>();
  const [mounted, setMounted] = createSignal(false);
  createEffect(
    () => props.block,
    (block) => {
      if (block) setMounted(true);
    },
  );

  createEffect(
    () =>
      props.block && props.terminal && props.native
        ? { leaf: props.leafId, pty: props.ptyId }
        : null,
    (target) => {
      setShell(undefined);
      if (!target || (target.leaf !== undefined && target.pty === undefined))
        return;
      let current = true;
      const request =
        target.pty !== undefined
          ? commands.ptySessionShell(target.pty)
          : commands.ptyShellName();
      void request
        .then((value) => {
          if (current)
            setShell(
              value
                ?.split(/[\\/]/)
                .pop()
                ?.replace(/\.exe$/i, "") || undefined,
            );
        })
        .catch(() => {});
      return () => {
        current = false;
      };
    },
  );

  // The space around the prompt belongs to it: a click there goes on typing.
  const onMouseDown = (event: MouseEvent & { currentTarget: HTMLElement }) => {
    const target = event.target as Element;
    if (
      event.button !== 0 ||
      // The list of folders sends its events here from outside the bar.
      !event.currentTarget.contains(target) ||
      target.closest("button, .cm-editor, input")
    )
      return;
    event.preventDefault();
    event.currentTarget.querySelector<HTMLElement>(".cm-content")?.focus();
  };

  return (
    <Show when={props.block || mounted()}>
      <div
        role="presentation"
        onMouseDown={onMouseDown}
        data-input-bar=""
        data-state={props.block ? "open" : "closed"}
        class="terax-reveal"
        aria-hidden={props.block ? "false" : "true"}
        inert={!props.block}
      >
        <div>
          <div class="shrink-0 border-t border-border/60 bg-foreground/[0.02] px-3 py-2">
            <div class="flex flex-col gap-2 rounded-lg px-1 py-1">
              <Show when={props.terminal}>
                <div class="flex flex-wrap items-center gap-1.5">
                  {OS && (
                    <Chip title={OS}>
                      <OsIcon os={OS} />
                    </Chip>
                  )}
                  <Show when={props.cwd}>
                    {(cwd) => (
                      <FolderButton
                        path={cwd()}
                        home={props.home}
                        environment={props.environment}
                        showHidden={props.showHidden}
                        onCd={props.onCd}
                        title={cwd()}
                        class="inline-flex h-[22px] cursor-pointer items-center gap-1.5 rounded-md border border-border/40 bg-foreground/[0.03] px-2 text-[11px] leading-none text-foreground/75 hover:bg-accent hover:text-foreground aria-expanded:bg-accent"
                      >
                        <Icon
                          icon={Folder01Icon}
                          size={11}
                          strokeWidth={1.75}
                          class="shrink-0 text-foreground/60"
                        />
                        <span class="max-w-[24rem] truncate font-medium">
                          {homeRelativePath(cwd(), props.home)}
                        </span>
                      </FolderButton>
                    )}
                  </Show>
                  <Show when={props.branch}>
                    {(branch) => (
                      <Chip
                        title={`Branch: ${branch()}`}
                        label={branch()}
                        icon={GitBranchIcon}
                      />
                    )}
                  </Show>
                  <Show when={shell()}>
                    {(name) => <Chip label={name()} icon={CommandLineIcon} />}
                  </Show>
                </div>
              </Show>
              <Show when={shellPrompt()}>
                {(prompt) => {
                  const Shell = dynamic(() => prompt().Shell);
                  return (
                    <Shell leafId={prompt().leaf} focused={props.focused} />
                  );
                }}
              </Show>
            </div>
          </div>
        </div>
      </div>
    </Show>
  );
}
