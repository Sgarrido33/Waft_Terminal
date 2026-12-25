import { commands, type Welcome } from "@/core/commands";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";

/** The main window shows its first screen again, whole or for the agents. */
export async function showWelcome(kind: Welcome) {
  await commands.settingsUpdate({ welcome: kind }, null);
  await (await WebviewWindow.getByLabel("main"))?.setFocus();
  // Settings always stays above the main window, so it would cover that screen.
  const here = getCurrentWindow();
  if (here.label === "settings") await here.close();
}
