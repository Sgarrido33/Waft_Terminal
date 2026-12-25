/** Only for the branch that measures: see src-tauri/src/modules/pty/trace.rs. */
import { invoke } from "@tauri-apps/api/core";

let flags: readonly string[] = [];
let offsetUs = 0;
let marks: string[] = [];
let ready: Promise<void> | null = null;

export const latencyFlag = (name: string): boolean => flags.includes(name);

export function markLatency(stage: string, value = 0, at = performance.now()) {
  if (latencyFlag("trace"))
    marks.push(`${Math.round(at * 1000 + offsetUs)} ${stage} ${value}\n`);
}

const ask = (text: string) =>
  invoke<[number, string]>("pty_latency_trace", { marks: text });

export function startLatencyTrace(): Promise<void> {
  ready ??= start().catch(() => undefined);
  return ready;
}

async function start(): Promise<void> {
  flags = (await ask(""))[1].split(",");
  if (!latencyFlag("trace")) return;
  // The shortest of these round trips tells best how the two clocks differ.
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 30; i++) {
    const before = performance.now();
    const [native] = await ask("");
    const after = performance.now();
    if (after - before >= best) continue;
    best = after - before;
    offsetUs = native - ((before + after) / 2) * 1000;
  }
  markLatency("clock", Math.round(best * 1000));
  setInterval(() => {
    if (!marks.length) return;
    const text = marks.join("");
    marks = [];
    void ask(text);
  }, 2000);
}
