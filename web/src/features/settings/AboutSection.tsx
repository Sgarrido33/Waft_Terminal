import { Button } from "@/ui/button";
import { Icon } from "@/ui/Icon";
import {
  Alert02Icon,
  GithubIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { getName, getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { arch, platform } from "@tauri-apps/plugin-os";
import { createSignal, onSettled } from "solid-js";
import { SettingGroup, SettingRow, useSettings } from "./form";
import { showWelcome } from "./showWelcome";

const REPO_URL = "https://github.com/Sgarrido33/Warp_Alt";
const BASE_URL = "https://github.com/crynta/terax-ai";

const PLATFORM_LABEL: Record<string, string> = {
  macos: "macOS",
  windows: "Windows",
  linux: "Linux",
  ios: "iOS",
  android: "Android",
  freebsd: "FreeBSD",
};

export function AboutGroups() {
  const [version, setVersion] = createSignal("");
  const [name, setName] = createSignal("Warp_Alt");
  const [build, setBuild] = createSignal("");
  const form = useSettings();
  onSettled(() => {
    form.submit(async () => {
      const [version, name] = await Promise.all([getVersion(), getName()]);
      setVersion(version);
      setName(name);
      try {
        const os = platform();
        setBuild(`${PLATFORM_LABEL[os] ?? os} · ${arch()}`);
      } catch {
        setBuild("");
      }
    });
  });
  const link = (label: string, icon: typeof GithubIcon, url: string) => (
    <Button
      variant="ghost"
      size="sm"
      class="text-[12px]"
      onClick={() => form.submit(() => openUrl(url))}
    >
      <Icon icon={icon} size={13} strokeWidth={1.75} />
      {label}
    </Button>
  );
  return (
    <SettingGroup title="About">
      <SettingRow
        setting="about"
        label={
          <span class="flex items-center gap-2.5">
            <img src="/logo.png" alt="" class="size-6" draggable={false} />
            {name()}
          </span>
        }
        description={
          <span class="select-text">
            {build() ? `${build()} · v${version()}` : `v${version()}`} ·
            io.github.sgarrido33.warpalt · Apache 2.0
          </span>
        }
        below={
          <div class="-ml-3 flex flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              class="text-[12px]"
              onClick={() => form.submit(() => showWelcome("new"))}
            >
              <Icon icon={SparklesIcon} size={13} strokeWidth={1.75} />
              Show the tour
            </Button>
            {link("Source code", GithubIcon, REPO_URL)}
            {link("Based on Terax", GithubIcon, BASE_URL)}
            {link("Report a problem", Alert02Icon, `${REPO_URL}/issues/new`)}
          </div>
        }
      />
    </SettingGroup>
  );
}
