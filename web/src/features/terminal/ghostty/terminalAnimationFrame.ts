import {
  latencyFlag,
  markLatency,
} from "@/features/terminal/lib/latencyTrace";

// A visible webview can keep delivering PTY updates and timers while its
// animation callback is held until the next interaction. Bound that wait
// once per scheduled draw, never once per pane or PTY notification.
const FRAME_TIMEOUT_MS = 250;

export function requestTerminalFrame(paint: FrameRequestCallback): () => void {
  let pending = true;
  const draw = (at: number) => {
    paint(at);
    markLatency("drawn", Math.round(performance.now() - at));
  };
  if (latencyFlag("eager")) {
    queueMicrotask(() => {
      if (!pending) return;
      pending = false;
      draw(performance.now());
    });
    return () => {
      pending = false;
    };
  }
  const frame = requestAnimationFrame((at) => {
    if (!pending) return;
    pending = false;
    clearTimeout(deadline);
    draw(at);
  });
  const deadline = setTimeout(() => {
    if (!pending) return;
    cancel();
    draw(performance.now());
  }, FRAME_TIMEOUT_MS);

  function cancel() {
    if (!pending) return;
    pending = false;
    cancelAnimationFrame(frame);
    clearTimeout(deadline);
  }
  return cancel;
}
