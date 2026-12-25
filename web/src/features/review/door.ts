import type { AgentEntity_Serialize, Tab_Serialize } from "@/core/commands";
import { sameEditorPath } from "@/core/desktopPaths";
import type { PaneCapabilities } from "@/features/panes";
import { createEffect, createMemo, createSignal, untrack } from "solid-js";
import { openReview, reviewTarget } from "./open";
import type { PaneAgent } from "./ReviewCard";

type Pane = PaneCapabilities["terminal"];

const nameOf = (agent: string) => agent[0].toUpperCase() + agent.slice(1);
const asks = (state: string) =>
  state === "needs-approval" || state === "needs-input";
/** Agents put a mark that changes all the time before their title. */
const plainTitle = (title?: string | null) =>
  title?.replace(/^[^\p{L}\p{N}]+/u, "").trim() || undefined;

/** Opens the card for what is on screen, and keeps it there from tab to tab. */
export function reviewDoor(options: {
  folder(): string | null | undefined;
  tab(): Tab_Serialize | undefined;
  pane(): Pane | undefined;
  agents(): Record<string, AgentEntity_Serialize> | undefined;
  /** The tabs an agent can be brought on screen from. */
  tabs(): readonly Tab_Serialize[] | undefined;
  /** The checkout a folder is in. */
  rootOf(folder: string): Promise<string | null>;
  /** Brings a terminal on screen, and says when it is there. */
  show(tabId: number, leafId: number, ptyId: number): Promise<Pane | undefined>;
}) {
  const session = () => {
    const ptyId = options.pane()?.ptyId;
    if (ptyId === undefined) return;
    const entity = Object.values(options.agents() ?? {}).find(
      (agent) => agent.ptyId === ptyId,
    );
    return entity?.session?.state === "exited" ? undefined : entity?.session;
  };
  const working = () => session()?.state === "working";

  createEffect(
    () => {
      const tab = options.tab();
      return tab?.kind === "terminal"
        ? { id: tab.id, folder: options.folder() }
        : undefined;
    },
    (now, before) => {
      const target = untrack(reviewTarget);
      if (!target || !now?.folder) return;
      // A worker's checkout stays until another terminal comes to the front.
      if (target.agent && (!before || before.id === now.id)) return;
      if (target.folder !== now.folder || target.agent)
        openReview({
          folder: now.folder,
          follow: target.follow && untrack(working),
          focus: false,
          item: target.item,
        });
    },
  );

  /** Agents in the other terminals, and the folder each one works in. */
  const others = createMemo(() => {
    const target = reviewTarget();
    if (!target || target.agent || target.item) return [];
    const shown = options.pane()?.ptyId;
    return Object.values(options.agents() ?? {}).flatMap((entity) => {
      const { ptyId, leafId, tabId, session } = entity;
      const tab = options.tabs()?.find(({ id }) => id === tabId);
      if (!session || session.state === "exited" || tab?.kind !== "terminal")
        return [];
      const folder = session.cwd ?? tab.cwd;
      if (ptyId === null || leafId === null || ptyId === shown || !folder)
        return [];
      return [{ ptyId, leafId, tab, session, folder, title: entity.title }];
    });
  });
  const [roots, setRoots] = createSignal<ReadonlyMap<string, string | null>>(
    new Map(),
  );
  // Agents report many times a second. Git is asked only about other folders.
  const folders = createMemo(() => {
    const found = others();
    const own = reviewTarget()?.folder;
    return found.length && own
      ? [...new Set([own, ...found.map(({ folder }) => folder)])]
          .sort()
          .join("\0")
      : "";
  });
  createEffect(folders, (folders) => {
    if (!folders) return;
    let gone = false;
    void Promise.all(
      folders
        .split("\0")
        .map(
          async (folder) =>
            [folder, await options.rootOf(folder).catch(() => null)] as const,
        ),
    ).then((found) => {
      if (!gone) setRoots(new Map(found));
    });
    return () => {
      gone = true;
    };
  });

  async function pasteElsewhere(
    { ptyId, leafId, tab }: ReturnType<typeof others>[number],
    text: string,
  ) {
    const pane = await options.show(tab.id, leafId, ptyId);
    const state = untrack(options.agents)?.[ptyId]?.session?.state;
    // It may have asked or ended meanwhile, and the text would answer or run.
    if (!pane || !state || state === "exited" || asks(state)) return false;
    return pane.pasteText?.(text) ?? false;
  }

  return {
    open() {
      const folder = options.folder();
      if (folder) openReview({ folder, follow: working() });
    },
    /**
     * Who can take comments: the agent in the terminal on screen, or else the
     * ones that work in this checkout in other terminals.
     */
    agents(): PaneAgent[] {
      const current = session();
      const paste = options.pane()?.pasteText;
      if (current && paste)
        return [
          {
            id: current.ptyId,
            name: nameOf(current.agent),
            asking: asks(current.state),
            paste,
          },
        ];
      const own = roots().get(reviewTarget()?.folder ?? "");
      if (!own) return [];
      const here = options.tab()?.id;
      return others()
        .filter(({ folder }) =>
          sameEditorPath(roots().get(folder) ?? undefined, own),
        )
        .sort(
          (a, b) =>
            Number(b.tab.id === here) - Number(a.tab.id === here) ||
            b.session.startedAt - a.session.startedAt,
        )
        .map((other) => ({
          id: other.ptyId,
          name: nameOf(other.session.agent),
          title: other.tab.customTitle || plainTitle(other.title),
          asking: asks(other.session.state),
          paste: (text) => pasteElsewhere(other, text),
        }));
    },
  };
}
