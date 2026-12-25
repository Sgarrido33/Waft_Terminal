/** `{{name}}` or `{{name:usual value}}`. Others, like `{{.Names}}`, are text. */
const PART =
  /\{\{\s*([\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+)*)\s*(?::([^{}\n]*))?\}\}/gu;

export type Part = { name: string; usual: string };

/** Every name once, in order. The first usual value counts. */
export function commandParts(command: string): Part[] {
  const parts = new Map<string, Part>();
  for (const [, name, usual = ""] of command.matchAll(PART)) {
    const known = parts.get(name);
    if (!known) parts.set(name, { name, usual: usual.trim() });
    else if (!known.usual) known.usual = usual.trim();
  }
  return [...parts.values()];
}

/** The name of a command that got none. */
export const usualName = (command: string) =>
  [...command.split("\n")[0]].slice(0, 80).join("").trim();

export function fillCommand(
  command: string,
  values: Readonly<Record<string, string>>,
): string {
  return command.replace(PART, (_, name: string) => values[name] ?? "");
}
