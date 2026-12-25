import { readFile } from "node:fs/promises";
import { resolveShortcut } from "@/features/shortcuts/lib/resolveShortcut";
import {
  buildShortcuts,
  matchBinding,
} from "@/features/shortcuts/shortcutCatalog";
import { WIN_LINUX_DEFAULTS } from "@/features/shortcuts/shortcutDefaults";
import type { ShortcutId } from "@/features/shortcuts/shortcutTypes";
import type { GhosttyTerminalModelApi } from "@/features/terminal/ghostty/GhosttyTerminalModel";
import { TeraxGhostty } from "@terax/ghostty-core/adapted";
import type { KeyEvent } from "@terax/ghostty-core/protocol";
import { describe, expect, it, vi } from "vitest";
import { FakeElement, FakeTextArea } from "../../../ghostty/input/fakeTextArea";
import { GhosttyInputController } from "../../../ghostty/input/GhosttyInputController";
import { ghosttyWasmPath } from "../../ghosttyWasmPath";

/**
 * Every key of the two Spanish keyboards of Windows, through the real input
 * controller and the real encoder. Each row is the physical key and what it
 * types alone, with Shift and with AltGr; `+` before a character marks a dead
 * key and `-` a level that types nothing.
 */
const vk = (rows: string) =>
  rows
    .trim()
    .split("\n")
    .map((row) => row.trim().split(" "));

/** Read from Windows with ToUnicodeEx (layout 080A). */
const LATIN_AMERICA = vk(`
  Backquote | ° ¬
  Digit1 1 ! -
  Digit2 2 " -
  Digit3 3 # -
  Digit4 4 $ -
  Digit5 5 % -
  Digit6 6 & -
  Digit7 7 / -
  Digit8 8 ( -
  Digit9 9 ) -
  Digit0 0 = -
  Minus ' ? \\
  Equal ¿ ¡ -
  KeyQ q Q @
  BracketLeft +´ +¨ -
  BracketRight + * ~
  Semicolon ñ Ñ -
  Quote { [ +^
  Backslash } ] +\`
  IntlBackslash < > -
  Comma , ; -
  Period . : -
  Slash - _ -`);

/** The published table of layout 040A; not read from a Windows that has it. */
const SPAIN = vk(`
  Backquote º ª \\
  Digit1 1 ! |
  Digit2 2 " @
  Digit3 3 · #
  Digit4 4 $ +~
  Digit5 5 % €
  Digit6 6 & ¬
  Digit7 7 / -
  Digit8 8 ( -
  Digit9 9 ) -
  Digit0 0 = -
  Minus ' ? -
  Equal ¡ ¿ -
  KeyQ q Q -
  KeyE e E €
  BracketLeft +\` +^ [
  BracketRight + * ]
  Semicolon ñ Ñ -
  Quote +´ +¨ {
  Backslash ç Ç }
  IntlBackslash < > -
  Comma , ; -
  Period . : -
  Slash - _ -`);

type Press = Partial<KeyboardEvent> & { altGraph?: boolean };
type Typed = { code: string; char: string; shift: boolean; altGr: boolean };

const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");
const isDead = (cell: string) => cell.length > 1;

/** Every character a layout types, dead keys apart. */
function typed(layout: string[][]): Typed[] {
  const rows = [...layout];
  for (const letter of LETTERS) {
    const code = `Key${letter.toUpperCase()}`;
    if (!rows.some((row) => row[0] === code))
      rows.push([code, letter, letter.toUpperCase(), "-"]);
  }
  return rows.flatMap(([code, plain, shifted, altGr]) =>
    [
      { char: plain, shift: false, altGr: false },
      { char: shifted, shift: true, altGr: false },
      { char: altGr, shift: false, altGr: true },
    ]
      .filter(
        ({ char, altGr: level }) => !isDead(char) && !(level && char === "-"),
      )
      .map((level) => ({ code, ...level })),
  );
}

const cores = new Map<string, ReturnType<typeof TeraxGhostty.loadBytes>>();
function core() {
  let loaded = cores.get("core");
  if (!loaded) {
    loaded = readFile(ghosttyWasmPath("ghostty-vt.wasm")).then((bytes) =>
      TeraxGhostty.loadBytes(Uint8Array.from(bytes).buffer),
    );
    cores.set("core", loaded);
  }
  return loaded;
}

const clipboard = vi.hoisted(() => ({ text: "" }));
vi.mock("@/features/terminal/lib/terminalClipboard", () => ({
  readTerminalClipboard: async () => clipboard.text,
}));

const E = "\x1b";

function keyEvent(press: Press, type = "keydown"): KeyboardEvent {
  const { altGraph = false, ...rest } = press;
  return Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    key: "",
    code: "",
    keyCode: 0,
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    repeat: false,
    isComposing: false,
    getModifierState: (name: string) => name === "AltGraph" && altGraph,
    ...rest,
  }) as KeyboardEvent;
}

async function keyboard(flags = 0) {
  const terminal = (await core()).createTerminal(80, 24);
  terminal.write(new TextEncoder().encode(`${E}[=${flags}u`));
  const input = new FakeTextArea();
  const sent: string[] = [];
  const controller = new GhosttyInputController({
    model: {
      cols: 80,
      rows: 24,
      modes: () => terminal.modes(),
      mode: (value: number) => terminal.mode(value),
      kittyKeyboardFlags: () => terminal.kittyKeyboardFlags(),
      encodeKey: (event: KeyEvent) => terminal.encodeKey(event),
      cursor: () => ({ x: 0, y: 0, visible: true }),
      scrollToBottom: () => false,
      scrollPosition: () => ({ offset: 0, history: 0 }),
      scrollBy: () => false,
    } as unknown as GhosttyTerminalModelApi,
    input: input as unknown as HTMLTextAreaElement,
    pointerTarget: new FakeElement() as unknown as HTMLElement,
    cellSize: () => ({ width: 10, height: 20 }),
    isMac: false,
    isWindows: true,
    onCopy: () => false,
    onData: (bytes) => sent.push(new TextDecoder().decode(bytes)),
  });
  return {
    /** The bytes of one press. Windows types `text` if nothing took the key. */
    press(values: Press, text = "") {
      sent.length = 0;
      const down = keyEvent(values);
      input.dispatchEvent(down);
      for (const data of down.defaultPrevented ? "" : text)
        input.dispatchEvent(
          Object.assign(new Event("beforeinput", { cancelable: true }), {
            inputType: data === "\n" ? "insertLineBreak" : "insertText",
            data: data === "\n" ? null : data,
            isComposing: false,
          }),
        );
      const bytes = sent.join("");
      input.dispatchEvent(keyEvent(values, "keyup"));
      return { bytes, prevented: down.defaultPrevented };
    },
    blur: () => input.dispatchEvent(new Event("blur")),
    compose(text: string) {
      sent.length = 0;
      input.dispatchEvent(new Event("compositionstart"));
      input.dispatchEvent(
        Object.assign(new Event("compositionend"), { data: text }),
      );
      return sent.join("");
    },
    dispose() {
      controller.dispose();
      terminal.dispose();
    },
  };
}

/** Presses every row and lists the ones whose bytes are not the expected. */
async function wrong(
  flags: number,
  rows: readonly { name: string; press: Press; bytes: string }[],
) {
  const keys = await keyboard(flags);
  try {
    return rows.flatMap(({ name, press, bytes }) => {
      const got = keys.press(press).bytes;
      return got === bytes
        ? []
        : [`${name}: ${JSON.stringify(got)} for ${JSON.stringify(bytes)}`];
    });
  } finally {
    keys.dispose();
  }
}

const CSI_U = (codepoint: number, mods: number) => `${E}[${codepoint};${mods}u`;

describe.each([
  ["Latin America", LATIN_AMERICA],
  ["Spain", SPAIN],
])("the keyboard of %s", (_, layout) => {
  const keys = typed(layout);
  const plain = keys.filter((key) => !key.altGr);
  const altGr = keys.filter((key) => key.altGr);

  // 0 is a shell, 1 is what Claude Code turns on, 3 adds the releases.
  it.each([0, 1, 3])(
    "types every character (Kitty flags %s)",
    async (flags) => {
      expect(
        await wrong(
          flags,
          plain.map(({ code, char, shift }) => ({
            name: `${code} ${char}`,
            press: { key: char, code, shiftKey: shift },
            bytes: char,
          })),
        ),
      ).toEqual([]);
    },
  );

  // Chromium clears Ctrl and Alt under AltGr; older builds left them on.
  it.each([
    [0, false],
    [0, true],
    [1, false],
    [1, true],
    [3, false],
    [3, true],
  ])(
    "types every AltGr character (Kitty flags %s, Ctrl+Alt reported: %s)",
    async (flags, chord) => {
      expect(
        await wrong(
          flags,
          altGr.map(({ code, char }) => ({
            name: `${code} ${char}`,
            press: {
              key: char,
              code,
              ctrlKey: chord,
              altKey: chord,
              altGraph: true,
            },
            bytes: char,
          })),
        ),
      ).toEqual([]);
    },
  );

  it.each([0, 1, 3])("sends accents once (Kitty flags %s)", async (flags) => {
    const h = await keyboard(flags);
    try {
      for (const [code, ...cells] of layout)
        for (const [level, cell] of cells.entries()) {
          if (!isDead(cell)) continue;
          const dead = h.press({
            key: "Dead",
            code,
            shiftKey: level === 1,
            altGraph: level === 2,
          });
          expect(dead, `${code} ${cell}`).toEqual({
            bytes: "",
            prevented: false,
          });
          // With a space the accent stands alone, on the Space key.
          expect(h.press({ key: cell[1], code: "Space" }, cell[1]).bytes).toBe(
            cell[1],
          );
          for (const text of [cell[1], `${cell[1]}x`])
            expect(h.compose(text)).toBe(text);
        }
      // Windows gives the next key the accented letter.
      for (const [char, code] of [
        ["á", "KeyA"],
        ["é", "KeyE"],
        ["Í", "KeyI"],
        ["ü", "KeyU"],
      ]) {
        h.press({ key: "Dead", code: "Quote" });
        const press = { key: char, code, shiftKey: char === "Í" };
        expect(h.press(press, char).bytes).toBe(char);
      }
    } finally {
      h.dispose();
    }
  });

  it("sends the control byte of Ctrl+letter, and the key under Kitty", async () => {
    const rows = (expected: (letter: string) => string) =>
      LETTERS.filter((letter) => letter !== "v").map((letter) => ({
        name: `Ctrl+${letter}`,
        press: {
          key: letter,
          code: `Key${letter.toUpperCase()}`,
          ctrlKey: true,
        },
        bytes: expected(letter),
      }));
    expect(
      await wrong(
        0,
        rows((letter) => String.fromCharCode(letter.charCodeAt(0) & 0x1f)),
      ),
    ).toEqual([]);
    expect(
      await wrong(
        1,
        rows((letter) => CSI_U(letter.charCodeAt(0), 5)),
      ),
    ).toEqual([]);
  });

  it("sends Alt+letter, with ñ among them", async () => {
    const rows = (expected: (letter: string) => string) =>
      [...LETTERS, "ñ"].map((letter) => ({
        name: `Alt+${letter}`,
        press: {
          key: letter,
          code: letter === "ñ" ? "Semicolon" : `Key${letter.toUpperCase()}`,
          altKey: true,
        },
        bytes: expected(letter),
      }));
    expect(
      await wrong(
        0,
        rows((letter) => `${E}${letter}`),
      ),
    ).toEqual([]);
    expect(
      await wrong(
        1,
        rows((letter) => CSI_U(letter.codePointAt(0) ?? 0, 3)),
      ),
    ).toEqual([]);
  });

  it("sends Ctrl and Alt with punctuation", async () => {
    const symbols = plain.filter(
      ({ char, shift }) => !shift && !/^[a-z]$/.test(char),
    );
    const row = (
      modifier: "Ctrl" | "Alt",
      expected: (char: string) => string,
    ) =>
      symbols.map(({ code, char }) => ({
        name: `${modifier}+${char}`,
        press: {
          key: char,
          code,
          ctrlKey: modifier === "Ctrl",
          altKey: modifier === "Alt",
        },
        bytes: expected(char),
      }));
    const point = (char: string) => char.codePointAt(0) ?? 0;
    expect(
      await wrong(
        0,
        row("Alt", (char) => `${E}${char}`),
      ),
    ).toEqual([]);
    expect(
      await wrong(
        1,
        row("Alt", (char) => CSI_U(point(char), 3)),
      ),
    ).toEqual([]);
    expect(
      await wrong(
        1,
        row("Ctrl", (char) => CSI_U(point(char), 5)),
      ),
    ).toEqual([]);
  });

  it("keeps the default shortcuts off every key that types", () => {
    const taken: string[] = [];
    for (const [id, bindings] of Object.entries(WIN_LINUX_DEFAULTS))
      for (const binding of bindings)
        for (const { code, char, shift, altGr: level } of keys)
          for (const chord of level ? [false, true] : [false])
            if (
              matchBinding(
                keyEvent({
                  key: char,
                  code,
                  shiftKey: shift,
                  ctrlKey: chord,
                  altKey: chord,
                  altGraph: level,
                }),
                binding,
                id as ShortcutId,
              )
            )
              taken.push(`${id} takes ${char}`);
    expect(taken).toEqual([]);
  });

  it("never gives one key to two default shortcuts", () => {
    const shared = plain.flatMap(({ code, char, shift }) => {
      const press = { key: char, code, ctrlKey: true, shiftKey: shift };
      const ids = buildShortcuts(false).filter(({ id, defaultBindings }) =>
        defaultBindings.some((b) => matchBinding(keyEvent(press), b, id)),
      );
      return ids.length > 1
        ? [`${char}: ${ids.map(({ id }) => id).join(" and ")}`]
        : [];
    });
    expect(shared).toEqual([]);
  });

  it("can press every default shortcut", () => {
    const named =
      "Enter Tab PageUp PageDown Home ArrowUp ArrowDown ArrowLeft ArrowRight";
    const presses = [
      ...plain,
      { code: "Space", char: " ", shift: false },
      ...named
        .split(" ")
        .flatMap((key) =>
          [false, true].map((shift) => ({ code: key, char: key, shift })),
        ),
    ];
    const shortcuts = buildShortcuts(false);
    const missing = shortcuts.flatMap(({ id, defaultBindings }) =>
      defaultBindings.length === 0 ||
      defaultBindings.some((binding) =>
        presses.some(({ code, char, shift }) => {
          const event = keyEvent({
            key: char,
            code,
            shiftKey: shift,
            ctrlKey: !!binding.ctrl,
            altKey: !!binding.alt,
          });
          return (
            matchBinding(event, binding, id) &&
            resolveShortcut(event, {
              shortcuts,
              user: {},
              hasHandler: () => true,
            }) === id
          );
        }),
      )
        ? []
        : [id],
    );
    expect(missing).toEqual([]);
  });
});

it("sends the keys Claude Code reads, with and without Kitty", async () => {
  const rows = (kitty: boolean) =>
    [
      [{ key: "Enter", shiftKey: true }, `${E}\r`, CSI_U(13, 2)],
      [{ key: "Tab", shiftKey: true }, `${E}[Z`, CSI_U(9, 2)],
      [{ key: "Escape" }, E, `${E}[27u`],
      [{ key: "Enter" }, "\r", "\r"],
      [{ key: "Tab" }, "\t", "\t"],
      [{ key: "Backspace" }, "\x7f", "\x7f"],
    ].map(([press, legacy, report]) => ({
      name: JSON.stringify(press),
      press: { code: (press as Press).key, ...(press as Press) },
      bytes: (kitty ? report : legacy) as string,
    }));
  expect(await wrong(0, rows(false))).toEqual([]);
  expect(await wrong(1, rows(true))).toEqual([]);
});

describe("an accent before a key that does not take it", () => {
  const dead = { key: "Dead", code: "Quote", altGraph: true };
  const f = { key: "f", code: "KeyF" };
  const slash = { key: "/", code: "Digit7", shiftKey: true };
  const shift = { key: "Shift", code: "ShiftLeft", shiftKey: true };
  const named = (key: string, more: Press = {}) => ({
    key,
    code: key,
    ...more,
  });

  /** Each step is a key and what Windows types for it if nothing takes it. */
  it.each<[string, [Press, string?][], string]>([
    ["a letter", [[dead], [f, "^f"]], "^f"],
    ["a key with Shift", [[dead], [shift], [slash, "~/"]], "~/"],
    ["the same letter again", [[f, "f"], [dead], [f, "^f"], [f, "f"]], "f^ff"],
    ["Enter", [[dead], [named("Enter"), "~\n"]], "~\r"],
    ["another accent", [[dead], [dead, "^^"], [f, "f"]], "^^f"],
    [
      "itself, held down",
      [[dead], [{ ...dead, repeat: true }, "^^"], [{ ...dead, repeat: true }]],
      "^^",
    ],
    ["a space", [[dead], [{ key: "^", code: "Space" }, "^"], [f, "f"]], "^f"],
    [
      "a vowel",
      [[dead], [{ key: "\u00ea", code: "KeyE" }, "\u00ea"]],
      "\u00ea",
    ],
    ["Backspace, which takes it back", [[dead], [named("Backspace")]], ""],
    [
      "a second Backspace",
      [[dead], [named("Backspace")], [named("Backspace")]],
      "\x7f",
    ],
    [
      "Backspace after two accents",
      [[dead], [dead, "^^"], [named("Backspace")]],
      "^^\x7f",
    ],
    [
      "Ctrl+Backspace, which deletes a word",
      [[dead], [named("Backspace", { ctrlKey: true })]],
      "\x17",
    ],
    ["Escape", [[dead], [named("Escape")], [f, "f"]], `${E}f`],
    [
      "Shift+Enter, still a new line",
      [[dead], [named("Enter", { shiftKey: true })]],
      `${E}\r`,
    ],
    [
      "Ctrl+C",
      [[dead], [{ key: "c", code: "KeyC", ctrlKey: true }], [f, "f"]],
      "\x03f",
    ],
  ])("is typed once: %s", async (_, steps, bytes) => {
    const h = await keyboard();
    try {
      expect(
        steps.map(([press, text]) => h.press(press, text).bytes).join(""),
      ).toBe(bytes);
    } finally {
      h.dispose();
    }
  });

  it("is forgotten when the terminal loses focus", async () => {
    const h = await keyboard();
    try {
      h.press(dead);
      h.blur();
      expect(h.press(named("Backspace")).bytes).toBe("\x7f");
    } finally {
      h.dispose();
    }
  });
});

// Vim users press Ctrl+[ for Escape; in Latin America `[` is Shift and `{`.
it("sends Escape for Ctrl+[ where [ needs Shift", async () => {
  const press = { key: "[", code: "Quote", ctrlKey: true, shiftKey: true };
  const id = resolveShortcut(keyEvent(press), {
    shortcuts: buildShortcuts(false),
    user: {},
    hasHandler: () => true,
  });
  expect(id).toBeNull();
  expect(await wrong(0, [{ name: "Ctrl+[", press, bytes: E }])).toEqual([]);
});
