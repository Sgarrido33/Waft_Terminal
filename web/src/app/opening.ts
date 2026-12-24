/**
 * The main window stays hidden until what a person should see first is there.
 * On a first start that is the welcome, not the workspace behind it.
 */
const PAINT_MS = 100;
/** Something went wrong with the first screen. A late window beats none. */
const GIVE_UP_MS = 3000;

let done = false;
let finish: () => void = () => {};
const ready = new Promise<void>((resolve) => {
  finish = resolve;
});
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Whether the first screen is there, so that later ones may enter softly. */
export const hasOpened = () => done;

export function firstScreenReady() {
  done = true;
  finish();
}

/** A hidden window may get no frames, so the wait for them has an end. */
const painted = () =>
  Promise.race([
    new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ),
    wait(PAINT_MS),
  ]);

export const firstScreen = () =>
  Promise.race([ready.then(painted), wait(GIVE_UP_MS)]);
