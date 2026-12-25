import { commands, type SavedCommand } from "@/core/commands";
import { errorText } from "@/core/errorText";
import { toast } from "@/ui/toast";
import { usualName } from "./parts";

/** Keeps a command that already ran, without asking for a name. */
export async function keepCommand(
  saved: readonly SavedCommand[] | undefined,
  text: string,
): Promise<void> {
  const command = text.trim();
  const id = "saved-command";
  // The whole list is written, so without it the others would be lost.
  if (!saved) {
    toast.error("Could not save this command", {
      id,
      description: "The settings are still loading. Try again.",
    });
    return;
  }
  if (saved.some((item) => item.command === command)) {
    toast.message("Already in your saved commands", { id });
    return;
  }
  const item = { id: crypto.randomUUID(), name: usualName(command), command };
  try {
    await commands.settingsUpdate({ savedCommands: [...saved, item] }, null);
    toast.success("Command saved", {
      id,
      description: "Find it by name in the command palette.",
    });
  } catch (error) {
    toast.error("Could not save this command", {
      id,
      description: errorText(error),
    });
  }
}
