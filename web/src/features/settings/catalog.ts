import type { Settings_Serialize } from "@/core/commands";

export const PAGE_GROUPS = [
  {
    label: "Waft",
    pages: [
      "general",
      "terminal",
      "appearance",
      "editor",
      "projects",
      "shortcuts",
      "privacy",
    ],
  },
  { label: "Coding agents", pages: ["agents", "notifications"] },
] as const;

export type PageId = (typeof PAGE_GROUPS)[number]["pages"][number];

export const PAGES: Record<PageId, { label: string; words: string }> = {
  agents: { label: "Agents", words: "claude codex gemini pi opencode grok" },
  notifications: { label: "Notifications", words: "alerts" },
  projects: { label: "Projects", words: "worktrees folders repositories git" },
  privacy: { label: "Privacy", words: "data security reads" },
  terminal: { label: "Terminal", words: "console command line" },
  editor: { label: "Files and editor", words: "code explorer" },
  appearance: { label: "Appearance", words: "look design colors style" },
  shortcuts: { label: "Shortcuts", words: "keyboard keys" },
  general: { label: "General", words: "app system" },
};

/** Links from older versions and from the main window. */
export const PAGE_ALIASES: Record<string, PageId> = {
  themes: "appearance",
  about: "general",
};

type SettingKey = keyof Settings_Serialize;

export type SettingEntry = {
  page: PageId;
  label: string;
  text?: string;
  /** What people type when they look for it. */
  words?: string;
  /** Stored settings this row edits, when the row is not named after one. */
  keys?: readonly SettingKey[];
  /** The row to show while this one is hidden. */
  under?: string;
};

/**
 * Every row of the settings window. Rows take their texts from here, so search
 * cannot miss one or show an old name.
 */
export const SETTINGS = {
  "agent.claude": {
    page: "agents",
    label: "Claude Code",
    text: "Set up, version, alerts and start command",
    words:
      "anthropic claude install update setup connect hooks restart mcp tools model effort flags command signed in login usage limits quota status line remote control phone mobile",
    keys: ["agentLaunchCommands", "claudeUsageLimits"],
  },
  "agent.codex": {
    page: "agents",
    label: "Codex",
    text: "Set up, version, alerts and start command",
    words:
      "openai chatgpt install update setup connect hooks trust restart mcp tools model effort flags command signed in login",
    keys: ["agentLaunchCommands"],
  },
  "agent.others": {
    page: "agents",
    label: "Other agents",
    text: "Gemini, Pi, OpenCode and Grok",
    words: "google gemini pi opencode grok xai install hooks alerts command",
    keys: ["agentLaunchCommands"],
  },
  "workers.access": {
    page: "agents",
    label: "Starting access",
    text: "Workers can edit their project unless started read-only.",
    words:
      "network permissions access sandbox yolo bypass approve approvals allow workers subagents delegate orchestration",
  },
  "workers.prompts": {
    page: "agents",
    label: "Permission requests",
    text: "Only you can approve a worker’s requests.",
    words: "permissions approve approvals ask allow prompts workers subagents",
  },
  "workers.limits": {
    page: "agents",
    label: "Worker limits",
    words:
      "limit maximum parallel concurrent workers subagents loop cost budget hourly",
  },
  agentNotifications: {
    page: "notifications",
    label: "Agent alerts",
    text: "When an agent needs an answer or is done.",
    words: "notify notifications banner popup mute silence do not disturb",
  },
  agentNotificationSound: {
    page: "notifications",
    label: "Sound",
    words: "beep audio ring noise mute volume silent notifications",
  },
  "notifications.test": {
    page: "notifications",
    label: "Try it",
    words: "test notification check blocked system permission",
  },
  "notifications.agents": {
    page: "notifications",
    label: "Who can alert you",
    words: "hooks claude codex gemini pi alerts source",
  },
  "projects.worktrees": {
    page: "projects",
    label: "Where new worktrees go",
    words: "worktree location folder directory branch copy isolate",
  },
  "projects.files": {
    page: "projects",
    label: "Set it for a project",
    words:
      "project.toml worktreeinclude env copy files branch prefix setup configuration",
  },
  "projects.open": {
    page: "projects",
    label: "Open projects",
    words: "repository worktree branch prefix env files",
  },
  defaultWorkspaceEnv: {
    page: "projects",
    label: "New spaces run in",
    text: "Terminals and agents of a new space. Change an open space in the status bar.",
    words: "wsl windows linux ubuntu distro environment workspace",
  },
  showExternalSessions: {
    page: "privacy",
    label: "Show sessions from outside Waft",
    text: "Claude and Codex sessions from other apps and terminals.",
    words: "external sessions read history claude app codex app found hide",
  },
  showScratchSessions: {
    page: "privacy",
    label: "Show Claude app chats without a folder",
    text: "Those in scratch folders, under No project. When off, only the search finds them.",
    words: "scratch sessions quick chats claude app no project hide clutter",
  },
  "privacy.reads": {
    page: "privacy",
    label: "What Waft reads for this",
    words: "transcript data files access private telemetry",
  },
  "privacy.network": {
    page: "privacy",
    label: "What leaves this computer",
    words: "telemetry analytics tracking account network internet upload cloud",
  },
  terminalFontFamily: {
    page: "terminal",
    label: "Font",
    text: "Automatic prefers an installed Nerd Font.",
    words: "font family typeface nerd font ligatures icons jetbrains",
  },
  terminalFontSize: {
    page: "terminal",
    label: "Text size",
    words: "font size bigger smaller letters zoom terminal",
  },
  terminalFontWeight: {
    page: "terminal",
    label: "Text weight",
    words: "font bold thin thick medium",
  },
  terminalLetterSpacing: {
    page: "terminal",
    label: "Letter spacing",
    words: "tracking kerning narrow wide font",
  },
  terminalCursorStyle: {
    page: "terminal",
    label: "Cursor shape",
    words: "cursor style block bar beam underline caret",
  },
  terminalCursorBlink: {
    page: "terminal",
    label: "Blinking cursor",
    text: "Off saves a little power.",
    words: "cursor blink flashing caret cpu battery",
  },
  terminalScrollSpeed: {
    page: "terminal",
    label: "Scroll speed",
    words: "mouse wheel trackpad fast slow scrolling",
  },
  terminalScrollback: {
    page: "terminal",
    label: "History",
    text: "Lines in each terminal, about 3 KB each.",
    words: "scrollback buffer lines memory ram output",
  },
  terminalShell: {
    page: "terminal",
    label: "Shell",
    text: "For new terminals.",
    words: "zsh bash fish powershell pwsh cmd default shell integrated",
  },
  terminalMacOptionAsAlt: {
    page: "terminal",
    label: "Option key as Alt",
    text: "Off types special characters.",
    words: "meta alt option key mac readline emacs umlaut",
  },
  terminalRenderer: {
    page: "terminal",
    label: "Drawing",
    text: "For new terminals. Use WebGL only if text looks broken. It draws at most 12 panes.",
    words: "renderer webgpu webgl gpu graphics glitch broken slow rendering",
  },
  terminalScreenReader: {
    page: "terminal",
    label: "Screen reader support",
    text: "Offers the output as readable text.",
    words: "accessibility voiceover nvda a11y blind",
  },
  editorFontSize: {
    page: "editor",
    label: "Editor text size",
    words: "font size code bigger smaller",
  },
  vimMode: {
    page: "editor",
    label: "Vim keys",
    words: "vim mode keybindings vi modal",
  },
  editorWordWrap: {
    page: "editor",
    label: "Wrap long lines",
    words: "word wrap soft wrap scrolling",
  },
  editorWordWrapColumn: {
    page: "editor",
    label: "Wrap at column",
    text: "Earlier when the editor is narrower.",
    words: "word wrap column width 80",
    under: "editorWordWrap",
  },
  editorAutoSave: {
    page: "editor",
    label: "Save automatically",
    words: "auto save autosave",
  },
  editorAutoSaveDelay: {
    page: "editor",
    label: "Save after",
    words: "auto save delay milliseconds autosave",
    under: "editorAutoSave",
  },
  editorFormatOnSave: {
    page: "editor",
    label: "Format when saving",
    words: "format on save prettier formatter biome lint",
  },
  editorFormatter: {
    page: "editor",
    label: "Formatter",
    words: "prettier biome ruff rustfmt gofmt clang shfmt zig format",
    under: "editorFormatOnSave",
  },
  editorCustomFormatCommand: {
    page: "editor",
    label: "Formatter command",
    text: "{file} stands for the saved file.",
    words: "custom command formatter format",
    under: "editorFormatOnSave",
  },
  editorFormatterByLang: {
    page: "editor",
    label: "Different formatter for a language",
    words: "override python ruff language formatter",
    under: "editorFormatOnSave",
  },
  "editor.lsp": {
    page: "editor",
    label: "Language servers",
    text: "Completion, errors and go to definition",
    words:
      "lsp rust-analyzer typescript python go pyright gopls clangd intellisense completion diagnostics custom server",
    keys: ["lspActivation", "lspCustomServers"],
  },
  showHidden: {
    page: "editor",
    label: "Show hidden files",
    text: "Also in search.",
    words: "dotfiles .env gitignore invisible explorer tree",
  },
  explorerGitDecorations: {
    page: "editor",
    label: "Show Git changes in the file list",
    words: "git decorations colors modified ignored explorer tree",
  },
  theme: {
    page: "appearance",
    label: "Light or dark",
    words: "dark mode light mode night system appearance",
  },
  zoomLevel: {
    page: "appearance",
    label: "Interface size",
    words: "zoom scale bigger smaller ui large text",
  },
  themeId: {
    page: "appearance",
    label: "Theme",
    words: "colors catppuccin palette import create custom theme file",
  },
  editorTheme: {
    page: "appearance",
    label: "Code colors",
    text: "Automatic follows the theme.",
    words: "editor theme syntax highlighting colors",
  },
  windowVibrancy: {
    page: "appearance",
    label: "See-through window frame",
    text: "Panes stay solid.",
    words: "vibrancy mica transparent blur glass translucent",
  },
  squareCorners: {
    page: "appearance",
    label: "Square window corners",
    text: "The close button reaches the corner.",
    words: "rounded round radius border edges sharp straight close button",
  },
  background: {
    page: "appearance",
    label: "Background picture",
    words: "wallpaper image photo opacity blur",
    keys: [
      "backgroundKind",
      "backgroundImageId",
      "backgroundOpacity",
      "backgroundBlur",
    ],
  },
  shortcuts: {
    page: "shortcuts",
    label: "Keyboard shortcuts",
    words: "keybindings hotkeys keys rebind change reset",
  },
  autostart: {
    page: "general",
    label: "Open at login",
    words: "autostart launch startup boot start automatically",
  },
  restoreWindowState: {
    page: "general",
    label: "Remember window size and position",
    text: "From the next start.",
    words: "restore window position reopen",
  },
  confirmCloseRunningTerminal: {
    page: "general",
    label: "Ask before closing a running command",
    text: "Unsaved files always ask.",
    words: "confirm quit kill process close tab pane window terminal warning",
  },
  keepRunning: {
    page: "general",
    label: "Keep working after closing the window",
    text: "While an agent or a command runs, closing only hides Waft. Its icon next to the clock brings it back or quits it.",
    words:
      "background tray close hide quit persist detach agents running minimize",
  },
  keepAwake: {
    page: "general",
    label: "Keep the computer awake",
    text: "The screen can still turn off. Closing the lid still sleeps.",
    words: "sleep suspend awake caffeine power energy battery idle agents",
  },
  about: {
    page: "general",
    label: "About Waft",
    words: "version build license source github website report issue bug help",
  },
} as const satisfies Record<string, SettingEntry>;

export type SettingId = keyof typeof SETTINGS;

export const settingEntry = (id: SettingId): SettingEntry => SETTINGS[id];

export const isPage = (id: string): id is PageId => Object.hasOwn(PAGES, id);
