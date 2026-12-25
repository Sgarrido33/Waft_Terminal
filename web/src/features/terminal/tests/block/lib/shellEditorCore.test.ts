import { completionStatus, startCompletion } from "@codemirror/autocomplete";
import { EditorSelection } from "@codemirror/state";
import { runScopeHandlers } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { createShellEditor } from "../../../block/lib/shellEditorCore";

it("keeps the complete draft and selection until the session accepts Enter", () => {
  const onSubmit = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  const editor = createShellEditor({
    parent: document.body,
    fontFamily: "monospace",
    fontSize: 14,
    fontWeight: "400",
    environment: { windows: () => false, paths: async () => null },
    onSubmit,
    onInterrupt: vi.fn(),
  });
  const { view } = editor;
  const enter = () =>
    runScopeHandlers(
      view,
      new KeyboardEvent("keydown", { key: "Enter" }),
      "editor",
    );
  try {
    const draft = "echo first\necho last";
    editor.setValue(draft);
    const selection = EditorSelection.create(
      [EditorSelection.range(4, 0), EditorSelection.cursor(draft.length)],
      1,
    );
    view.dispatch({ selection });
    expect(enter()).toBe(true);
    expect(editor.getValue()).toBe(draft);
    expect(view.state.selection.eq(selection)).toBe(true);
    expect(enter()).toBe(true);
    expect(editor.getValue()).toBe("");
    expect(onSubmit.mock.calls).toEqual([[draft], [draft]]);
  } finally {
    editor.destroy();
  }
});

it("moves through the history after Ctrl+R, not through the completions", async () => {
  // jsdom has no layout.
  Element.prototype.scrollIntoView = () => {};
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  const editor = createShellEditor({
    parent: document.body,
    fontFamily: "monospace",
    fontSize: 14,
    fontWeight: "400",
    environment: { windows: () => false, paths: async () => null },
    onSubmit: vi.fn(),
    onInterrupt: vi.fn(),
    commandNames: () => ["gist", "git"],
    historyList: async () => ["git push", "git pull"],
  });
  const { view } = editor;
  const press = (key: string, init: KeyboardEventInit = {}) =>
    runScopeHandlers(
      view,
      new KeyboardEvent("keydown", { key, ...init }),
      "editor",
    );
  try {
    editor.focus();
    editor.setValue("gi");
    startCompletion(view);
    await vi.waitFor(() => expect(completionStatus(view.state)).toBe("active"));
    // CodeMirror ignores keys for a moment after its list appears.
    await new Promise((done) => setTimeout(done, 100));
    press("r", { ctrlKey: true });
    await vi.waitFor(() =>
      expect(document.querySelector(".cm-history-item")).not.toBeNull(),
    );
    press("ArrowDown");
    press("Enter");
    expect(editor.getValue()).toBe("git pull");
  } finally {
    editor.destroy();
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    Reflect.deleteProperty(Range.prototype, "getClientRects");
  }
});
