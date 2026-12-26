import type { JSX } from "@solidjs/web";
import { type Element, Loading, lazy } from "solid-js";

export type DialogProps = {
  title: string;
  onDismiss: () => void;
  children?: Element;
  description?: Element;
  class?: string;
  wide?: boolean;
  hideHeader?: boolean;
  /** A press beside it does not put it away. */
  keepOpenOutside?: boolean;
  showCloseButton?: boolean;
  /** Is there from its first frame instead of fading in. */
  atOnce?: boolean;
  initialFocus?: () => HTMLElement | undefined;
  returnFocus?: HTMLElement;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  onKeyDown?: JSX.EventHandler<HTMLDivElement, KeyboardEvent>;
  shortcutScope?: string;
};

const DialogSurface = lazy(() => import("@/ui/dialog-surface"), {
  export: "DialogSurface",
});

/** Where a dialog that just closed will put focus, until it does. */
export const returning: { to: globalThis.Element | null } = { to: null };

function Modal(props: DialogProps & { alert?: boolean }) {
  const active = document.activeElement;
  // One that opens as another closes takes over where that one came from.
  const previous =
    props.returnFocus ??
    (active === document.body ? (returning.to ?? active) : active);
  return (
    <Loading>
      <DialogSurface {...props} restoreFocus={previous} />
    </Loading>
  );
}

export function Dialog(props: DialogProps) {
  return <Modal {...props} />;
}

export function AlertDialog(props: DialogProps & { description: Element }) {
  return <Modal {...props} alert />;
}
