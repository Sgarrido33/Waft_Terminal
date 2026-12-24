const DRIVE = /^[A-Za-z]:$/;
const SHARE = /^\/\/[^/]+\/[^/]+$/;

/** Forward slashes, and no slash at the end except in a root. */
export function tidy(path: string): string {
  const slashed = path.replace(/\\/g, "/");
  const cut =
    slashed.length > 1 ? slashed.replace(/([^/])\/+$/, "$1") : slashed;
  return DRIVE.test(cut) ? `${cut}/` : cut;
}

export function join(dir: string, name: string): string {
  return dir.endsWith("/") ? dir + name : `${dir}/${name}`;
}

/** The folder around this one, or nothing at the top of a disk or share. */
export function parentOf(path: string): string | undefined {
  const dir = tidy(path);
  if (dir === "/" || /^[A-Za-z]:\/$/.test(dir) || SHARE.test(dir)) return;
  const cut = dir.lastIndexOf("/");
  if (cut < 0) return;
  return tidy(cut === 0 ? "/" : dir.slice(0, cut));
}

/** The name to show for a folder: its own, or the whole root. */
export function nameOf(path: string): string {
  const dir = tidy(path);
  return parentOf(dir) ? dir.slice(dir.lastIndexOf("/") + 1) : dir;
}

/**
 * What typed text means while `base` is open: the folder to list, and the start
 * of a name in it. A plain word only filters. Text with a slash, a drive or `~`
 * is a path.
 */
export function readQuery(
  text: string,
  base: string,
  home: string | null,
): { dir: string; filter: string } {
  let query = text.replace(/\\/g, "/").trimStart();
  if (query === "~" || DRIVE.test(query) || query === "..") query += "/";
  const cut = query.lastIndexOf("/");
  if (cut < 0) return { dir: tidy(base), filter: query.trim() };
  const filter = query.slice(cut + 1).trim();
  let path = query.slice(0, cut + 1);
  if (path.startsWith("~/") && home) path = join(tidy(home), path.slice(2));
  const absolute = path.startsWith("/") || /^[A-Za-z]:\//.test(path);
  let dir = absolute ? "" : tidy(base);
  if (absolute) {
    const root =
      /^\/\/[^/]+\/[^/]+/.exec(path)?.[0] ??
      /^[A-Za-z]:\//.exec(path)?.[0] ??
      "/";
    dir = tidy(root);
    path = path.slice(root.length);
  }
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    dir = part === ".." ? (parentOf(dir) ?? dir) : join(dir, part);
  }
  return { dir, filter };
}

/** Names that contain the text: first those that start with it, then those
 * with a word that does. The order of the list is kept inside each group. */
export function matching(names: readonly string[], filter: string): string[] {
  const text = filter.toLowerCase();
  if (!text) return [...names];
  const groups: [string[], string[], string[]] = [[], [], []];
  for (const name of names) {
    const at = name.toLowerCase().indexOf(text);
    if (at < 0) continue;
    const word = at > 0 && /[^\p{L}\p{N}]/u.test(name[at - 1]);
    groups[at === 0 ? 0 : word ? 1 : 2].push(name);
  }
  return groups.flat();
}
