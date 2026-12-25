import type { TerminalRenderer } from "@/core/commands";
import type { TerminalBackendKind } from "./contracts";

const STORAGE_KEY = "waft.experimental.terminal-backend";
const REFUSED_KEY = "waft.webgpu-refused";
const DEFAULT_BACKEND: TerminalBackendKind = "ghostty-webgpu";
export type Platform = "windows" | "linux" | "mac" | "other";

export function detectPlatform(userAgent: string): Platform {
  if (/Windows/i.test(userAgent)) return "windows";
  if (/Android|Linux|X11|CrOS/i.test(userAgent)) return "linux";
  if (/Mac|iPhone|iPad/i.test(userAgent)) return "mac";
  return "other";
}

const GHOSTTY_BACKENDS = new Set<TerminalBackendKind>([
  "ghostty-webgl",
  "ghostty-webgpu",
]);

function currentPlatform(): Platform {
  return detectPlatform(
    typeof navigator === "undefined" ? "" : navigator.userAgent,
  );
}

export type TerminalCoreKind = "native" | "adapted";

export function selectedTerminalCore(): TerminalCoreKind {
  return storedTerminalBackend() === "adapted" ? "adapted" : "native";
}

export function selectedTerminalBackend(): TerminalBackendKind {
  return (
    parseTerminalBackend(import.meta.env.VITE_TERMINAL_BACKEND) ??
    parseTerminalBackend(storedTerminalBackend()) ??
    DEFAULT_BACKEND
  );
}

function storedTerminalBackend(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setSelectedTerminalBackend(kind: TerminalBackendKind): void {
  if (typeof window === "undefined") return;
  try {
    if (kind === DEFAULT_BACKEND) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, kind);
  } catch {
    // Storage can be disabled by the webview policy. The build default remains.
  }
}

let refusedNow = false;

/**
 * Some drivers have no WebGPU adapter and end the GPU process when asked for
 * one. Each time takes the picture of every open terminal with it, and after
 * the second the webview refuses WebGL too. So it is asked once, and not again
 * until the webview changes.
 */
export function rememberWebGpuRefused(): void {
  refusedNow = true;
  try {
    window.localStorage.setItem(REFUSED_KEY, navigator.userAgent);
  } catch {
    // Without storage it is remembered until the window closes.
  }
}

export function webGpuRefusedNow(): boolean {
  return refusedNow;
}

function webGpuRefusedBefore(): boolean {
  try {
    return window.localStorage.getItem(REFUSED_KEY) === navigator.userAgent;
  } catch {
    return false;
  }
}

/** `again` asks once more in a new start, for who chose WebGPU in Settings. */
function canUseWebGpu(again = false): boolean {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) return false;
  return !refusedNow && (again || !webGpuRefusedBefore());
}

export type TerminalRendererCapabilities = {
  readonly webGpu: boolean;
  readonly webGl2: boolean;
  readonly wasmSimd: boolean;
};

export function resolveTerminalBackend(
  preferred: TerminalBackendKind,
  capabilities: TerminalRendererCapabilities,
): TerminalBackendKind {
  if (preferred === "ghostty-webgpu" && capabilities.webGpu) return preferred;
  if (capabilities.webGl2) return "ghostty-webgl";
  return "ghostty-webgl";
}

function resolvedTerminalBackend(): TerminalBackendKind {
  const preferred = selectedTerminalBackend();
  if (preferred === "ghostty-webgpu" && canUseWebGpu()) return preferred;
  return "ghostty-webgl";
}

/**
 * The backend new terminals use for a Settings choice. WebGPU (also under Automatic, which
 * additionally honours the experimental override) falls back to WebGL where the webview has
 * no WebGPU; WebGL is always WebGL.
 */
export function terminalBackendFor(
  setting: TerminalRenderer,
): TerminalBackendKind {
  if (setting === "webgl") return "ghostty-webgl";
  if (setting === "webgpu") {
    return canUseWebGpu(true) ? "ghostty-webgpu" : "ghostty-webgl";
  }
  return resolvedTerminalBackend();
}

/** Why new terminals draw with the renderer they do, for the diagnostics readout. */
export function terminalRendererReport(setting: TerminalRenderer = "auto") {
  const resolved = terminalBackendFor(setting);
  const wanted: TerminalBackendKind =
    setting === "webgl"
      ? "ghostty-webgl"
      : setting === "webgpu"
        ? "ghostty-webgpu"
        : selectedTerminalBackend();
  return {
    platform: currentPlatform(),
    setting,
    preferred: wanted,
    resolved,
    webGpuAvailable: canUseWebGpu(setting === "webgpu"),
    reason:
      resolved === wanted
        ? setting === "auto"
          ? "automatic"
          : "settings"
        : "WebGPU unavailable",
  };
}

function parseTerminalBackend(value: unknown): TerminalBackendKind | null {
  return GHOSTTY_BACKENDS.has(value as never)
    ? (value as TerminalBackendKind)
    : null;
}
