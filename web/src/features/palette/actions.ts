import type {
  SavedCommand,
  ShortcutId,
  SpaceMeta_Serialize,
  Tab_Serialize,
} from "@/core/commands";
import type { PaletteAction } from "@/features/palette/ShellPalette";
import { paneLeafIds } from "@/features/panes";
import type { Target } from "@/features/servers/sshCommand";
import { SHORTCUTS, type ShortcutHandlers } from "@/features/shortcuts";
import { nameText, type TabAgents, tabNames } from "@/features/tabs";
import {
  AiBrowserIcon,
  Bookmark02Icon,
  Cancel01Icon,
  DashboardSquare01Icon,
  FileEditIcon,
  FileSearchIcon,
  Folder01Icon,
  GitCompareIcon,
  Globe02Icon,
  IncognitoIcon,
  KeyboardIcon,
  LayoutTwoColumnIcon,
  LayoutTwoRowIcon,
  PaintBoardIcon,
  Search01Icon,
  ServerStack01Icon,
  Settings01Icon,
  SidebarLeftIcon,
  SmartPhone01Icon,
  SourceCodeIcon,
  TerminalIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";

type Entry = Pick<
  PaletteAction,
  "id" | "title" | "group" | "keywords" | "icon" | "trailing"
> & { shortcutId?: ShortcutId };

const APPEARANCES = [
  ["light", "Use light mode"],
  ["dark", "Use dark mode"],
] as const;

const catalogue: Entry[] = [
  {
    id: "settings.open",
    title: "Open settings",
    group: "General",
    keywords: ["preferences", "config"],
    icon: Settings01Icon,
    shortcutId: "settings.open",
  },
  {
    id: "theme.pick",
    title: "Change theme…",
    group: "General",
    keywords: ["theme", "appearance", "color"],
    icon: PaintBoardIcon,
  },
  {
    id: "shortcuts.open",
    title: "Keyboard shortcuts",
    group: "General",
    keywords: ["keys", "keybindings", "settings"],
    icon: KeyboardIcon,
  },
  {
    id: "spaces.overview",
    title: "Open spaces",
    group: "Spaces",
    keywords: ["spaces", "sessions", "overview", "organize", "manage", "move"],
    icon: DashboardSquare01Icon,
    shortcutId: "space.overview",
  },
  {
    id: "spaces.new",
    title: "New space",
    group: "Spaces",
    keywords: ["space", "session", "workspace", "group", "create"],
    icon: DashboardSquare01Icon,
  },
  {
    id: "tab.new",
    title: "New terminal",
    group: "Tabs",
    keywords: ["shell", "terminal", "new tab"],
    icon: TerminalIcon,
    shortcutId: "tab.new",
  },
  {
    id: "tab.newBlock",
    title: "New block terminal",
    group: "Tabs",
    keywords: ["blocks", "warp", "command blocks", "terminal"],
    icon: DashboardSquare01Icon,
    shortcutId: "tab.newBlock",
  },
  {
    id: "tab.newPrivate",
    title: "New private terminal",
    group: "Tabs",
    keywords: ["privacy", "private", "incognito", "not saved"],
    icon: IncognitoIcon,
    shortcutId: "tab.newPrivate",
  },
  {
    id: "tab.newEditor",
    title: "New file",
    group: "Tabs",
    keywords: ["file", "editor", "tab", "create"],
    icon: FileEditIcon,
    shortcutId: "tab.newEditor",
  },
  {
    id: "tab.newPreview",
    title: "New web preview",
    group: "Tabs",
    keywords: ["browser", "web", "localhost", "preview"],
    icon: Globe02Icon,
    shortcutId: "tab.newPreview",
  },
  {
    id: "tab.close",
    title: "Close tab or pane",
    group: "Tabs",
    keywords: ["close", "remove", "pane"],
    icon: Cancel01Icon,
    shortcutId: "tab.close",
  },
  {
    id: "pane.splitRight",
    title: "Split pane right",
    group: "Panes",
    keywords: ["terminal", "pane", "split", "right", "column"],
    icon: LayoutTwoColumnIcon,
    shortcutId: "pane.splitRight",
  },
  {
    id: "pane.splitDown",
    title: "Split pane down",
    group: "Panes",
    keywords: ["terminal", "pane", "split", "down", "row"],
    icon: LayoutTwoRowIcon,
    shortcutId: "pane.splitDown",
  },
  {
    id: "terminal.typeTogether",
    title: "Type in all visible panes",
    group: "Terminal",
    keywords: ["together", "broadcast", "sync", "every", "input", "stop"],
    icon: KeyboardIcon,
    shortcutId: "terminal.typeTogether",
  },
  {
    id: "terminal.folders",
    title: "Go to folder…",
    group: "Terminal",
    keywords: ["cd", "directory", "browse", "change folder"],
    icon: Folder01Icon,
    shortcutId: "terminal.folders",
  },
  {
    id: "git.graph",
    title: "Git history",
    group: "Git",
    keywords: ["graph", "log", "commits", "open"],
    icon: SourceCodeIcon,
  },
  {
    id: "git.source",
    title: "Go to Git",
    group: "Git",
    keywords: ["git", "source control", "changes", "staging", "diff"],
    icon: SourceCodeIcon,
    shortcutId: "pane.source",
  },
  {
    id: "agents.focus",
    title: "Go to agents",
    group: "View",
    keywords: ["sessions", "sidebar"],
    icon: AiBrowserIcon,
    shortcutId: "agents.focus",
  },
  {
    id: "git.review",
    title: "Review changes",
    group: "Git",
    keywords: ["review", "follow", "diff", "agent", "turn", "comment", "undo"],
    icon: GitCompareIcon,
    shortcutId: "review.toggle",
  },
  {
    id: "search.content",
    title: "Find in files",
    group: "Search",
    keywords: ["grep", "ripgrep", "text", "content", "search in files"],
    icon: FileSearchIcon,
    trailing: "#",
  },
  {
    id: "history.open",
    title: "Search command history",
    group: "Search",
    keywords: ["history", "shell", "rerun", "previous commands"],
    icon: TerminalIcon,
    trailing: ">",
  },
  {
    id: "search.focus",
    title: "Find in tab",
    group: "Search",
    keywords: ["find", "terminal", "editor", "current"],
    icon: Search01Icon,
    shortcutId: "search.focus",
  },
  {
    id: "explorer.search",
    title: "Search files by name",
    group: "Search",
    keywords: ["explorer", "workspace", "file", "open"],
    icon: Search01Icon,
    shortcutId: "explorer.search",
  },
  {
    id: "sidebar.toggle",
    title: "Toggle sidebar",
    group: "View",
    keywords: ["sidebar", "files", "explorer"],
    icon: SidebarLeftIcon,
    shortcutId: "sidebar.toggle",
  },
  {
    id: "explorer.toggleHidden",
    title: "Toggle hidden files",
    group: "View",
    keywords: ["dotfiles", "hidden", "explorer", "gitignore", "env"],
    icon: ViewIcon,
    shortcutId: "explorer.toggleHidden",
  },
];

type Context = {
  handlers: ShortcutHandlers;
  shortcut(id: ShortcutId): string;
  openShortcuts(): void;
  newSpace(): void;
  openGit(): void;
  saveAs?(): void;
  launchAgents?(): void;
  setUpAgents?(): void;
  /** For the Claude session on screen. */
  remoteControl?(): void;
  servers?: readonly Target[];
  openServers?(): void;
  connect?(target: Target): void;
  savedCommands?: readonly SavedCommand[];
  openSavedCommands?(): void;
  useSavedCommand?(command: SavedCommand): void;
  setAppearance?(theme: "light" | "dark"): void;
  quit?(): void;
  switchSpace(id: string): void;
  agents?: TabAgents;
  switchTab(id: number): void;
  spaces: readonly SpaceMeta_Serialize[];
  activeSpaceId?: string;
  tabs: readonly Tab_Serialize[];
  activeTab?: Tab_Serialize;
  root: string | null;
  searchable: boolean;
  canSplit: boolean;
};

export function paletteActions(ctx: Context): PaletteAction[] {
  const terminal =
    ctx.activeTab?.kind === "terminal" ? ctx.activeTab : undefined;
  const count = terminal ? paneLeafIds(terminal.tree).length : 0;
  const splitReason = ctx.canSplit ? undefined : "Four panes at most";
  const reasons: Record<string, string | undefined> = {
    "tab.close": ctx.tabs.length < 2 && count < 2 ? "Last tab" : undefined,
    "tab.newEditor": ctx.root ? undefined : "No folder open",
    "explorer.search": ctx.root ? undefined : "No folder open",
    "search.focus": ctx.searchable ? undefined : "Nothing to search here",
    "pane.splitRight": splitReason,
    "pane.splitDown": splitReason,
  };
  const runShortcut = (id: ShortcutId) => () =>
    ctx.handlers[id]?.(new KeyboardEvent("keydown"));
  // These three commands change the palette's own page or input.
  const changePage = () => {};
  const commands: Record<string, () => void> = {
    "theme.pick": changePage,
    "search.content": changePage,
    "history.open": changePage,
    "shortcuts.open": ctx.openShortcuts,
    "spaces.new": ctx.newSpace,
    "git.graph": ctx.openGit,
  };
  const actions: PaletteAction[] = catalogue.map((entry) => ({
    ...entry,
    shortcutLabel: entry.shortcutId && ctx.shortcut(entry.shortcutId),
    disabledReason: reasons[entry.id],
    run: entry.shortcutId ? runShortcut(entry.shortcutId) : commands[entry.id],
  }));
  if (ctx.saveAs)
    actions.push({
      id: "editor.saveAs",
      title: "Save file as…",
      group: "Editor",
      icon: FileEditIcon,
      run: ctx.saveAs,
    });
  if (ctx.launchAgents)
    actions.push({
      id: "agent.launch",
      title: "Launch agents",
      group: "Agents",
      icon: TerminalIcon,
      run: ctx.launchAgents,
    });
  if (ctx.setUpAgents)
    actions.push({
      id: "agent.setup",
      title: "Set up agents",
      group: "Agents",
      keywords: ["claude", "codex", "install", "hooks", "welcome", "start"],
      icon: Settings01Icon,
      run: ctx.setUpAgents,
    });
  if (ctx.remoteControl)
    actions.push({
      id: "agent.remoteControl",
      title: "Continue this session on your phone",
      group: "Agents",
      keywords: ["remote control", "claude", "mobile", "phone"],
      icon: SmartPhone01Icon,
      run: ctx.remoteControl,
    });
  if (ctx.openServers)
    actions.push({
      id: "servers.open",
      title: "Connect to a server…",
      group: "Servers",
      keywords: ["ssh", "remote", "host", "server", "add"],
      icon: ServerStack01Icon,
      run: ctx.openServers,
    });
  for (const target of ctx.servers ?? [])
    actions.push({
      id: `servers.${target.key}`,
      title: `Connect to ${target.name}`,
      group: "Servers",
      keywords: ["ssh", "server", target.detail],
      trailing: target.detail === target.name ? undefined : target.detail,
      icon: ServerStack01Icon,
      run: () => ctx.connect?.(target),
    });
  if (ctx.openSavedCommands)
    actions.push({
      id: "savedCommands.open",
      title: "Saved commands…",
      group: "Saved commands",
      keywords: ["workflow", "snippet", "prompt", "add", "edit", "new"],
      icon: Bookmark02Icon,
      run: ctx.openSavedCommands,
    });
  for (const command of ctx.savedCommands ?? [])
    actions.push({
      id: `savedCommands.${command.id}`,
      title: command.name,
      group: "Saved commands",
      keywords: ["saved", "workflow", "snippet", command.command.slice(0, 200)],
      icon: Bookmark02Icon,
      run: () => ctx.useSavedCommand?.(command),
    });
  if (ctx.setAppearance)
    for (const [theme, title] of APPEARANCES)
      actions.push({
        id: `appearance.${theme}`,
        title,
        group: "General",
        keywords: ["appearance", "theme"],
        icon: PaintBoardIcon,
        run: () => ctx.setAppearance?.(theme),
      });
  if (ctx.quit)
    actions.push({
      id: "app.quit",
      title: "Quit Warp_Alt",
      group: "General",
      keywords: ["exit", "close", "stop"],
      icon: Cancel01Icon,
      run: ctx.quit,
    });
  for (const space of ctx.spaces) {
    actions.push({
      id: `spaces.switch.${space.id}`,
      title: `Switch to ${space.name}`,
      group: "Spaces",
      icon: DashboardSquare01Icon,
      keywords: ["space", "switch", "session", space.name],
      disabledReason:
        space.id === ctx.activeSpaceId ? "Current space" : undefined,
      run: () => ctx.switchSpace(space.id),
    });
  }
  const names = tabNames(ctx.tabs, ctx.agents);
  for (const tab of ctx.tabs) {
    actions.push({
      id: `tabs.switch.${tab.id}`,
      title: nameText(names.get(tab.id)),
      group: "Tabs",
      keywords: ["tab", "switch", tab.kind],
      disabledReason: tab.id === ctx.activeTab?.id ? "Current tab" : undefined,
      run: () => ctx.switchTab(tab.id),
    });
  }
  const listed = new Set<string>(["tab.selectByIndex", "tab.next", "tab.prev"]);
  for (const entry of catalogue) {
    listed.add(entry.id);
    if (entry.shortcutId) listed.add(entry.shortcutId);
  }
  for (const item of SHORTCUTS) {
    if (
      listed.has(item.id) ||
      item.id.startsWith("commandPalette.") ||
      !ctx.handlers[item.id]
    )
      continue;
    actions.push({
      id: item.id,
      title: item.label,
      group: item.group,
      shortcutLabel: ctx.shortcut(item.id),
      run: runShortcut(item.id),
    });
  }
  return actions;
}
