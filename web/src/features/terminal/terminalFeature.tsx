import { reportError } from "@/app/close";
import {
  type CloseTarget,
  commands,
  type SpaceView_Serialize,
  type WorkspaceEnv,
} from "@/core/commands";
import { changeFolder, clearLineKeys, shellDialect } from "@/core/shellQuote";
import type {
  BeginEditorNavigation,
  PaneContentRegistry,
} from "@/features/panes";
import { ghosttyBlocks } from "@/features/terminal/ghostty/blockSessionRegistry";
import {
  clearGhosttySession,
  disposeGhosttySession,
  ghosttyPtyIdForLeaf,
  ghosttyTakesPaste,
  pasteIntoGhosttySession,
  setTypeTogether,
  typeIntoGhosttySession,
  writeToGhosttySession,
} from "@/features/terminal/ghostty/ghosttySession";
import type { TerminalSearchController } from "@/features/terminal/search/TerminalSearchController";
import { toast } from "@/ui/toast";
import {
  type Accessor,
  createSignal,
  Loading,
  lazy,
  onSettled,
  untrack,
} from "solid-js";
import { createAgentGroupLauncher } from "./launchAgentGroup";
import { TerminalPane, type TerminalPaneHandle } from "./TerminalPane";
import { createTerminalFileDrop } from "./terminalFileDrop";

const BlockPrompt = lazy(() => import("./BlockPrompt"));
const decorations = {
  matchBackground: "#515c6a",
  activeMatchBackground: "#d18616",
  matchOverviewRuler: "#d18616",
  activeMatchColorOverviewRuler: "#d18616",
};

export function createTerminalFeature(options: {
  space: Accessor<SpaceView_Serialize | undefined>;
  spaceId: Accessor<string | undefined>;
  environment: Accessor<WorkspaceEnv | undefined>;
  close(target: CloseTarget): void;
  beginEditorNavigation: BeginEditorNavigation;
}) {
  const drop = createTerminalFileDrop();
  const { launch, run } = createAgentGroupLauncher(
    options.space,
    options.spaceId,
  );
  const [together, setTogether] = createSignal<ReadonlySet<number>>(new Set());
  const Terminal: NonNullable<PaneContentRegistry["terminal"]> = (props) => {
    const [search, setSearch] = createSignal<TerminalSearchController>();
    const [ptyId, setPtyId] = createSignal<number>();
    let handle: TerminalPaneHandle | null = null;
    const { leafId, tabId } = untrack(() => ({
      leafId: props.leaf.id,
      tabId: props.tab.id,
    }));
    const searchTarget = {
      kind: "terminal" as const,
      setQuery(query: string) {
        if (query)
          search()?.findNext(query, { incremental: true, decorations });
        else search()?.clearDecorations();
      },
      clearQuery: () => search()?.clearDecorations(),
      findNext: (query: string) => search()?.findNext(query, { decorations }),
      findPrevious: (query: string) =>
        search()?.findPrevious(query, { decorations }),
      results: () => search()?.results?.(),
      focus: () => handle?.focus(),
    };
    onSettled(() =>
      props.registerCapabilities({
        get ptyId() {
          return ptyId();
        },
        get search() {
          return search() && searchTarget;
        },
        async insertCommand(text) {
          const terminal = handle;
          const stillFocused = () => handle === terminal && !!props.focused;
          if (!terminal || !stillFocused() || !text) return false;
          const blocks = ghosttyBlocks(leafId);
          const blockPrompt = blocks?.getMode() === "prompt";
          // Plain PTY input must not submit the recalled entry or send control keys.
          const checkedText = blockPrompt
            ? text.replace(/[\n\r\t]/g, "")
            : text;
          if (/\p{Cc}/u.test(checkedText)) {
            toast("Cannot insert command", {
              description: blockPrompt
                ? "The command contains terminal control characters."
                : "The shell prompt accepts a single line without control characters.",
            });
            return false;
          }
          if (blockPrompt) {
            if (!blocks.paste) return false;
            blocks.paste(text);
            return true;
          }
          try {
            const inserted = await terminal.writeAtPrompt(text, stillFocused);
            if (!stillFocused()) return false;
            if (inserted) terminal.focus();
            else
              toast("Terminal is busy", {
                description: "Return to the shell prompt to insert a command.",
              });
            return inserted;
          } catch (error) {
            reportError(error);
            return false;
          }
        },
        pasteText: (text) =>
          ghosttyTakesPaste(leafId) && pasteIntoGhosttySession(leafId, text),
        typeText: (text) => typeIntoGhosttySession(leafId, text),
        clear: () => {
          clearGhosttySession(leafId);
        },
        get navigateBlocks() {
          return props.tab.blocks
            ? (direction: -1 | 1) => {
                ghosttyBlocks(leafId)?.controller?.navigate(direction);
              }
            : undefined;
        },
        atEnd: () => !!handle?.atEnd(),
        toEnd() {
          handle?.toEnd();
          handle?.focus();
        },
        selection: () => handle?.getSelection() ?? null,
        async cd(path) {
          const terminal = handle;
          const id = ghosttyPtyIdForLeaf(leafId);
          if (!terminal || id === null) return;
          const dialect = shellDialect(await commands.ptySessionShell(id));
          if (
            handle !== terminal ||
            !props.focused ||
            ghosttyPtyIdForLeaf(leafId) !== id
          )
            return;
          if (!dialect)
            throw new Error(
              "Directory navigation is unavailable for this shell.",
            );
          const command = `${clearLineKeys(dialect)}${changeFolder(path, dialect)}\r`;
          if (await terminal.writeAtPrompt(command)) terminal.focus();
          else if (dialect === "cmd")
            toast("Not available in cmd", {
              description:
                "cmd does not say when it is ready. Type cd, or use PowerShell.",
            });
          else
            toast("Terminal is busy", {
              description:
                "Open a new tab to go there, or exit the running program.",
            });
        },
      }),
    );
    return (
      <TerminalPane
        leafId={leafId}
        tabId={tabId}
        visible={props.visible}
        focused={props.focused}
        blocks={props.tab.blocks}
        initialCwd={props.leaf.cwd ?? props.tab.cwd ?? undefined}
        returned={props.leaf.agent}
        dropTarget={drop.target() === leafId}
        together={together().has(leafId)}
        registerHandle={(_, next) => {
          handle = next;
        }}
        onPty={setPtyId}
        onSearchReady={(_, controller) => setSearch(controller)}
        onCwd={(_, cwd) => {
          void commands
            .workspacePane(tabId, { kind: "setCwd", leafId, cwd })
            .catch(reportError);
        }}
        onExit={() => options.close({ kind: "exitedLeaf", leafId })}
        beginEditorNavigation={options.beginEditorNavigation}
      />
    );
  };

  return {
    Terminal,
    launch,
    run,
    pathDrop: drop,
    /** What is typed in one of these panes goes to all of them. */
    typeTogether(leaves: readonly number[]) {
      const next = new Set(leaves);
      setTypeTogether(next);
      setTogether(next);
    },
    /** Types a slash command in an agent, in place of what is typed there. */
    async sendToAgent(leafId: number, command: string) {
      // Ctrl+U. Ctrl+Y brings the text back.
      if (!writeToGhosttySession(leafId, `\x15${command}`)) return;
      // Together with the text, Enter would be part of a paste.
      await new Promise((done) => setTimeout(done, 150));
      writeToGhosttySession(leafId, "\r");
    },
    dispose(leaves: readonly number[]) {
      for (const leaf of leaves) disposeGhosttySession(leaf);
    },
    Prompt(props: { leafId: number; focused: boolean }) {
      return (
        <Loading>
          <BlockPrompt {...props} environment={options.environment()} />
        </Loading>
      );
    },
  };
}
