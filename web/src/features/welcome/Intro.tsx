import { reportError } from "@/app/close";
import { useTheme } from "@/features/theme/ThemeProvider";
import { Icon } from "@/ui/Icon";
import { ArrowUpRight01Icon, GithubIcon } from "@hugeicons/core-free-icons";
import { openUrl } from "@tauri-apps/plugin-opener";
import { For, Show } from "solid-js";

const Mark = () => (
  <img src="/logo.png" alt="" class="wl-logo" draggable={false} />
);

const LOOKS = [
  ["system", "System"],
  ["light", "Light"],
  ["dark", "Dark"],
] as const;

/** A window as small as a stamp, in the colours of one mode. */
const Stamp = (props: { mode: "light" | "dark" }) => (
  <span class="wl-stamp" data-mode={props.mode} aria-hidden="true">
    <i />
    <b>
      <u />
      <u />
      <u />
    </b>
  </span>
);

export function Hello() {
  const theme = useTheme();
  return (
    <div class="wl-intro">
      <Mark />
      <h2>Welcome to Waft</h2>
      <p>The terminal for working with agents</p>
      <div class="wl-looks" role="radiogroup" aria-label="Appearance">
        <For each={LOOKS}>
          {([mode, name]) => (
            <label>
              <input
                type="radio"
                name="wl-look"
                class="sr-only"
                checked={theme.mode === mode}
                onChange={() => void theme.setMode(mode).catch(reportError)}
              />
              <span class="wl-look">
                <Show
                  when={mode === "system"}
                  fallback={<Stamp mode={mode as "light" | "dark"} />}
                >
                  <Stamp mode="light" />
                  <Stamp mode="dark" />
                </Show>
              </span>
              {name}
            </label>
          )}
        </For>
      </div>
    </div>
  );
}

const LINKS = [
  [
    "Source code",
    "Sgarrido33/waft_terminal",
    GithubIcon,
    "https://github.com/Sgarrido33/waft_terminal",
  ],
  [
    "Based on Terax",
    "crynta/terax-ai",
    GithubIcon,
    "https://github.com/crynta/terax-ai",
  ],
] as const;

export function Ready() {
  return (
    <div class="wl-intro">
      <Mark />
      <h2>You are all set</h2>
      <p>No account, no built-in AI, nothing to pay</p>
      <div class="wl-links">
        <For each={LINKS}>
          {([name, text, icon, url]) => (
            <button
              type="button"
              onClick={() => void openUrl(url).catch(reportError)}
            >
              <Icon icon={icon} size={22} strokeWidth={1.5} />
              <b>{name}</b>
              <small>{text}</small>
              <Icon icon={ArrowUpRight01Icon} size={15} strokeWidth={1.75} />
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
