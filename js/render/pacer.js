// Keeps the picture moving. It watches how far apart frames really are and gives up sharpness, then quality, before it
// gives up smoothness: down quickly, up slowly, and each time a step up does not hold it waits longer before the next try.
const WINDOW = 40, SPELL = 1500;  // one judgement: so many frames, or so many milliseconds if frames are few
const SLOW = 19.5, EASY = 17.4;   // milliseconds between frames
const PAUSE = 200;                // a gap this long is a hidden tab or a night being built, unless it goes on like that
const WAIT = 45;                  // judgements to let pass before trying a step again that did not hold

// setScale(k) asks for another render scale, lower() for the next quality down.
export function createPacer({ setScale, lower }) {
  let least = 0.6, most = 1, scale = 1, last = 0, easy = 0, roof = Infinity, patience = 0, wait = WAIT, slide = null, locked = 0;
  let sum = 0, n = 0, worst = 0, second = 0, long = 0;

  function go(to) {
    const k = Math.round(Math.min(most, Math.max(least, to)) * 20) / 20;
    if (k !== scale) { scale = k; setScale(k); }
  }
  function wipe() { sum = n = worst = second = 0; }

  return {
    fps: 0,
    get scale() { return scale; },
    // True once this quality has run smoothly at full sharpness for some seconds: worth trying the next one up.
    get ready() { return easy >= 8 && scale === most; },
    begin(range) { [least, most] = range; scale = most; easy = 0; roof = Infinity; wait = WAIT; slide = null; wipe(); },
    // Once per drawn frame, with the clock in milliseconds.
    beat(now) {
      const gap = now - last;
      last = now;
      long = gap > PAUSE ? long + 1 : 0;
      if (!(gap > 0) || (long && long < 4) || gap > 10 * PAUSE) { wipe(); return; }
      sum += gap; n++;
      if (gap > worst) { second = worst; worst = gap; } else if (gap > second) second = gap;
      if (n < WINDOW && (sum < SPELL || n < 6)) return;
      const mean = (sum - worst - second) / (n - 2);   // a hitch now and then is not the picture's fault
      wipe();
      this.fps = 1000 / mean;
      patience = Math.max(0, patience - 1);

      if (mean > SLOW && mean > locked * 1.25) {
        easy = 0;
        slide ||= { from: scale, mean };
        if (scale > least) {
          if (scale === roof) wait = Math.min(wait * 2, 16 * WAIT);
          roof = scale; patience = wait;
          go(scale * (mean > 45 ? 0.6 : 0.86));
          return;
        }
        // At the bottom and nothing gained: something else sets the pace, a battery saver or a slow screen. Take it all back.
        if (mean < 45 && mean > slide.mean * 0.9) { locked = mean; go(slide.from); slide = null; } else { slide = null; lower(); }
      } else if (mean < EASY || locked) {
        slide = null;
        const next = scale + 0.05;
        if (++easy >= 8 && scale < most && (next < roof || !patience)) { easy = 0; go(next); }
      } else { easy = 0; slide = null; }
    },
  };
}
