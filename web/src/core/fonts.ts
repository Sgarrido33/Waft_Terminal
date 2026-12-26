const NERD_FONT_CANDIDATES = [
  "JetBrainsMono Nerd Font",
  "JetBrainsMono Nerd Font Mono",
  "JetBrainsMonoNL Nerd Font",
  "FiraCode Nerd Font",
  "FiraCode Nerd Font Mono",
  "FiraMono Nerd Font",
  "MesloLGS NF",
  "MesloLGS Nerd Font",
  "MesloLGS Nerd Font Mono",
  "MesloLGM Nerd Font",
  "MesloLGM Nerd Font Mono",
  "Hack Nerd Font",
  "Hack Nerd Font Mono",
  "CaskaydiaCove Nerd Font",
  "CaskaydiaCove Nerd Font Mono",
  "CaskaydiaMono Nerd Font",
  "Iosevka Nerd Font",
  "Iosevka Term Nerd Font",
  "SauceCodePro Nerd Font",
  "SauceCodePro Nerd Font Mono",
  "SourceCodePro Nerd Font",
  "RobotoMono Nerd Font",
  "UbuntuMono Nerd Font",
  "DejaVuSansM Nerd Font",
  "Hasklug Nerd Font",
];

const SYMBOLS_FAMILY = "Waft Terminal Symbols";
const EXTENDED_SYMBOLS_FAMILY = "Waft Terminal Symbols MDI";

/**
 * Per codepoint, the first face that has the glyph wins. The installed Symbols Nerd
 * Font (complete) outranks the bundled subsets, which guarantee Powerline, Devicons,
 * Font Awesome, Codicons and Material Design icons without any installed font.
 */
const FALLBACK_CHAIN = `"JetBrains Mono", "Symbols Nerd Font Mono", "Symbols Nerd Font", "${SYMBOLS_FAMILY}", "${EXTENDED_SYMBOLS_FAMILY}", SFMono-Regular, Menlo, monospace`;

const PROBE_SAMPLES = ["mmmmmmmmmmlli", "Wim0123\ue0a0\ue718\u{f024b}"];
const PROBE_BASELINES = ["monospace", "serif", "sans-serif"];
const PROBE_SIZE = 72;

let detected: string | null = null;
let monoReady: Promise<void> | null = null;
let probeContext: CanvasRenderingContext2D | null | undefined;
const baselineWidths = new Map<string, number>();
const availability = new Map<string, boolean>();

export function ensureMonoFontsLoaded(): Promise<void> {
  if (monoReady) return monoReady;
  if (typeof document === "undefined" || !document.fonts?.load) {
    monoReady = Promise.resolve();
    return monoReady;
  }
  monoReady = Promise.allSettled([
    document.fonts.load('400 14px "JetBrains Mono"'),
    document.fonts.load('700 14px "JetBrains Mono"'),
  ]).then(() => undefined);
  return monoReady;
}

let symbolEpoch = 0;
const symbolListeners = new Set<() => void>();

/**
 * Faces most sessions never draw with. A loaded face stays in the memory of the page
 * and of the GPU process, about 4 MB for the icons alone, so each waits for its first glyph.
 */
const LAZY_FACES: {
  readonly covers: (codepoint: number) => boolean;
  readonly fonts: readonly string[];
  state: "idle" | "loading" | "settled";
}[] = [
  {
    // As the `unicode-range` of the Cyrillic faces in fonts.css.
    covers: (code) => (code >= 0x400 && code <= 0x4b1) || code === 0x2116,
    fonts: ['400 14px "JetBrains Mono"', '700 14px "JetBrains Mono"'],
    state: "idle",
  },
  {
    covers: (code) => code >= 0xe000 && code <= 0xf8ff,
    fonts: [`400 14px "${SYMBOLS_FAMILY}"`],
    state: "idle",
  },
  {
    covers: (code) => code >= 0xf0000 && code <= 0xffffd,
    fonts: [`400 14px "${EXTENDED_SYMBOLS_FAMILY}"`],
    state: "idle",
  },
];

/** Increments each time a lazily loaded glyph source arrives. */
export function symbolFontEpoch(): number {
  return symbolEpoch;
}

/** A lazily loaded glyph source (symbol face, procedural glyph code) arrived: terminals rebuild their atlases. */
export function notifySymbolFontsChanged(): void {
  symbolEpoch += 1;
  for (const listener of [...symbolListeners]) listener();
}

export function subscribeSymbolFonts(listener: () => void): () => void {
  symbolListeners.add(listener);
  return () => symbolListeners.delete(listener);
}

/**
 * True while the face that draws this character is not yet usable, and starts loading it
 * on the first call. Consumers draw nothing for the glyph meanwhile and are told to rebuild
 * their atlases when it arrives (`symbolFontEpoch`). A face that cannot load settles too,
 * so the glyph falls back to the system.
 */
export function glyphFacePending(codepoint: number): boolean {
  const face = LAZY_FACES.find(({ covers }) => covers(codepoint));
  if (!face || face.state === "settled") return false;
  if (face.state === "loading") return true;
  if (typeof document === "undefined" || !document.fonts?.load) {
    face.state = "settled";
    return false;
  }
  face.state = "loading";
  const text = String.fromCodePoint(codepoint);
  void Promise.allSettled(
    face.fonts.map((font) => document.fonts.load(font, text)),
  ).then(() => {
    face.state = "settled";
    notifySymbolFontsChanged();
  });
  return true;
}

export function resolveFontFamily(userInput: string): string {
  const name = userInput.trim();
  if (!name) return detectMonoFontFamily();
  const head = name.includes(",") ? name : quoteFamily(name);
  return `${head}, ${FALLBACK_CHAIN}`;
}

function quoteFamily(name: string): string {
  const family =
    name.startsWith("'") && name.endsWith("'") ? name.slice(1, -1) : name;
  return `"${family.replaceAll('"', "")}"`;
}

/**
 * Whether the canvas can use an installed family. `document.fonts.check` only knows
 * fonts declared with `@font-face` (WKWebView reports false for installed ones), so the
 * family is detected by its effect: any probe string that measures differently from the
 * generic family alone means the family exists. Several probes and baselines keep a font
 * whose metrics happen to equal one generic family from being missed.
 */
export function isFontAvailable(family: string): boolean {
  const name = family.trim();
  if (!name) return false;
  const known = availability.get(name);
  if (known !== undefined) return known;
  const context = measurementContext();
  if (!context) return false;
  let available = false;
  const quoted = name.includes(",") ? name : quoteFamily(name);
  for (const baseline of PROBE_BASELINES) {
    for (const sample of PROBE_SAMPLES) {
      const key = `${baseline}|${sample}`;
      let base = baselineWidths.get(key);
      if (base === undefined) {
        context.font = `${PROBE_SIZE}px ${baseline}`;
        base = context.measureText(sample).width;
        baselineWidths.set(key, base);
      }
      context.font = `${PROBE_SIZE}px ${quoted}, ${baseline}`;
      if (context.measureText(sample).width !== base) {
        available = true;
        break;
      }
    }
    if (available) break;
  }
  availability.set(name, available);
  return available;
}

export function detectMonoFontFamily(): string {
  if (detected) return detected;
  if (typeof document === "undefined") {
    detected = FALLBACK_CHAIN;
    return detected;
  }
  const font = NERD_FONT_CANDIDATES.find(isFontAvailable);
  detected = font ? `"${font}", ${FALLBACK_CHAIN}` : FALLBACK_CHAIN;
  return detected;
}

function measurementContext(): CanvasRenderingContext2D | null {
  if (probeContext !== undefined) return probeContext;
  probeContext =
    typeof document === "undefined"
      ? null
      : document.createElement("canvas").getContext("2d");
  return probeContext;
}
