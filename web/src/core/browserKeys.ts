import { IS_WINDOWS } from "@/core/platform";

/**
 * Whether WebView2 answers a key as a browser would: reload, search, print,
 * save, downloads, zoom by F-keys or moving the cursor through the page.
 */
function isBrowserKey(event: KeyboardEvent): boolean {
  if (/^F(3|5|7)$/.test(event.key)) return true;
  if (!event.ctrlKey || event.altKey) return false;
  return /^[fgjoprsu]$/i.test(event.key);
}

/**
 * Reloading the page closes every terminal and the agents in them, and
 * WebView2 does it for F5 and Ctrl+R whenever nothing else takes the key.
 * This runs last, so terminals, editors and shortcuts still get theirs.
 */
export function blockBrowserKeys(windows = IS_WINDOWS) {
  if (!windows) return;
  const onKeyDown = (event: KeyboardEvent) => {
    if (isBrowserKey(event)) event.preventDefault();
  };
  // A field that keeps its keys, such as the new name of a tab, would hide them
  // from the listener above, so there the key is blocked where it stops.
  const onStart = (event: KeyboardEvent) => {
    if (!isBrowserKey(event)) return;
    event.stopPropagation = () => {
      event.preventDefault();
      Event.prototype.stopPropagation.call(event);
    };
  };
  window.addEventListener("keydown", onStart, true);
  window.addEventListener("keydown", onKeyDown);
  return () => {
    window.removeEventListener("keydown", onStart, true);
    window.removeEventListener("keydown", onKeyDown);
  };
}
