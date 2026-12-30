// The keeper's own table: paper, a pen, brass and wood. Short, dry, close, and never two exactly alike.
export function createDesk({ engine, voices }) {
  const { ctx, rand, to } = engine;
  const { strike, puff, tone } = voices;
  const dest = to('room');
  let last = '', lastAt = -1;

  const knock = (t, gain, rate, low = 2600) => strike(dest, t, 'knock', { gain, rate: rate * rand.range(0.96, 1.04), low, kind: 'desk' });
  const brass = (t, gain, rate) => strike(dest, t, 'gear', { gain, rate: rate * rand.range(0.97, 1.03), kind: 'desk' });
  const rustle = (t, f0, f1, rise, fall, gain, pan = 0, pan1 = pan) => puff(dest, t, { colour: 'white', f0, f1, q: 0.7, rise, fall, gain, pan, pan1, kind: 'desk' });

  const SOUNDS = {
    page(t) { // lifted, carried over, laid flat
      rustle(t, 1500, 3400, 0.1, 0.16, 0.16, 0.25, -0.2);
      for (let i = 0; i < 4; i++) rustle(t + rand.range(0.02, 0.24), rand.range(2600, 5200), 3000, 0.004, 0.03, 0.1, rand.range(-0.2, 0.2));
      puff(dest, t + 0.25, { filter: 'lowpass', f0: 900, rise: 0.012, fall: 0.12, gain: 0.26, pan: -0.15, kind: 'desk' });
    },
    pen(t) { // three or four strokes of a steel nib
      for (let i = 0, at = 0, n = rand.int(3, 5); i < n; i++) { const long = rand.range(0.035, 0.085); rustle(t + at, rand.range(3000, 3900), rand.range(4300, 5600), 0.008, long, 0.2 * rand.range(0.6, 1), 0.1 + i * 0.03); at += long + rand.range(0.02, 0.06); }
    },
    tick(t) { brass(t, 0.3, 1.05); },
    press(t) { knock(t, 0.26, 1.7); brass(t + 0.008, 0.12, 0.8); },
    back(t) { knock(t, 0.2, 1.25, 1500); },
    stamp(t) {
      tone(dest, t, { f0: 150, f1: 58, slide: 0.05, rise: 0.002, fall: 0.13, gain: 0.26, kind: 'desk' });
      knock(t, 0.3, 0.9, 2000);
      rustle(t + 0.07, 1700, 2600, 0.03, 0.09, 0.035);
    },
    place(t) { knock(t, 0.24, 2.2, 3400); rustle(t, 2400, 1500, 0.003, 0.05, 0.05); }, // a brass weight on a paper chart
    lift(t) { rustle(t, 1500, 2900, 0.03, 0.07, 0.12); brass(t, 0.09, 0.9); },
    rub(t) { for (let i = 0; i < 4; i++) rustle(t + i * 0.085, i % 2 ? 2300 : 1700, i % 2 ? 1700 : 2300, 0.03, 0.05, 0.14, i % 2 ? 0.08 : -0.08); },
    shutter(t) { brass(t, 0.24, 0.8); knock(t + 0.004, 0.14, 2.4); brass(t + 0.075, 0.18, 0.62); },
    wind(t) { for (let i = 0; i < 7; i++) brass(t + i * 0.055, 0.12, 0.72 + i * 0.015); },
    no(t) { knock(t, 0.18, 0.7, 900); knock(t + 0.11, 0.12, 0.66, 800); },
  };
  const ALSO = { click: 'tick', select: 'tick', toggle: 'tick', slide: 'tick', key: 'tick', paper: 'page', turn: 'page', open: 'page', close: 'back', write: 'pen', sign: 'pen', draw: 'pen', put: 'place', drop: 'place', take: 'lift', erase: 'rub', photo: 'shutter', film: 'wind', error: 'no', deny: 'no' };

  // Names nobody has a sound for are let pass in silence.
  return (name) => {
    const what = SOUNDS[name] ? name : ALSO[name], t = ctx.currentTime;
    if (!what || (what === last && t - lastAt < 0.05)) return;
    last = what; lastAt = t;
    SOUNDS[what](t + 0.003);
  };
}
