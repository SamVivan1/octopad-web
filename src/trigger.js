// The pad's click engine, with the firmware's default timings (octopad.ino).
// hold fires while the key is still down, double fires on the second release,
// single fires once the double-click window has passed.
export const CLICK_MS = 250;
export const HOLD_MS = 450;

export function createTrigger(fire) {
  let count = 0, down = false, timer = 0;
  return {
    press() {
      if (down) return;
      down = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        count = 0;
        down = false;
        fire('hold');
      }, HOLD_MS);
    },
    release() {
      if (!down) return; // already reported as a hold
      down = false;
      clearTimeout(timer);
      count += 1;
      if (count >= 2) {
        count = 0;
        fire('double');
      } else {
        timer = setTimeout(() => {
          count = 0;
          fire('single');
        }, CLICK_MS);
      }
    },
    cancel() {
      clearTimeout(timer);
      down = false;
      count = 0;
    },
  };
}
