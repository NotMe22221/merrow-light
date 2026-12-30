// What the night has been told to do: scripted moments, and the lines that teach.
import { TUNE } from './tune.js';
import { blow, changeWeather, flash } from './weather.js';
import { cueBeast } from './creature.js';

const STORY = { midnight: true, creature: true, firework: true }; // the night does not end early while one of these is still to come

export function makeScript(w) {
  w.cues = (w.night.script || []).slice().sort((a, b) => a.t - b.t);
  w.lines = (w.night.teach || []).map((l) => {
    const [what, n] = l.when.split(':');
    return { what, n: n === undefined ? 1 : Number(n), text: l.text, said: false };
  });
  w.counts = {};
}

const CUES = {
  lightning(w, e) { flash(w, e.x ?? w.rolls.sea.range(-90, 90), e.y ?? w.rolls.sea.range(150, 260), e.power ?? 1); },
  gust(w, e) { blow(w, e.dir ?? w.state.weather.windDir, e.power ?? 0.8); },
  weather(w, e) { changeWeather(w, e.to || {}, e.over); },
  creature: cueBeast,
};

export function stepScript(w) {
  const { t } = w.state;
  while (w.cues.length && w.cues[0].t <= t) {
    const e = w.cues.shift();
    if (CUES[e.type]) CUES[e.type](w, e);
    else { // midnight, fireworks and anything else that is only to be seen and heard
      const { type, t: at, ...rest } = e;
      w.emit(type, rest);
    }
  }
  for (const l of w.lines) if (l.what === 't' && !l.said && t >= l.n) say(w, l);
}

export const storyToCome = (w) => w.cues.some((e) => STORY[e.type]);

// Something worth teaching has happened once more: enter, hail, lose, home, strike, lost, starve, horn, ghost, scrape, gate.
// (lose: a road drawn for a ship has run out while she was still at sea.)
export function count(w, what) {
  const n = (w.counts[what] = (w.counts[what] || 0) + 1);
  for (const l of w.lines) if (l.what === what && l.n === n && !l.said) say(w, l);
}

function say(w, l) {
  l.said = true;
  if (l.text) w.emit('teach', { text: l.text });
}

// ---- horn and rockets ----------------------------------------------------------------------------

export function makeTools(w) {
  const level = Math.max(0, Math.min(2, Math.round(w.load.hornLevel)));
  w.state.horn = { ready: level > 0, cool: 0, active: 0, level };
  w.state.rockets = { left: Math.max(0, Math.round(w.load.rockets)), active: 0, x: 0, y: 90 };
}

export function stepTools(w, dt, input, onHorn) {
  const { horn, rockets, lamp } = w.state;
  horn.active = Math.max(0, horn.active - dt / TUNE.horn.ring);
  if (horn.level) horn.cool = Math.max(0, horn.cool - dt / (TUNE.horn.cool[horn.level] * w.load.hornCool));
  horn.ready = horn.level > 0 && horn.cool === 0;
  if (input.horn && horn.ready) {
    horn.cool = horn.active = 1;
    horn.ready = false;
    w.emit('horn', { level: horn.level });
    onHorn(TUNE.horn.hold[horn.level]);
    w.count('horn');
  }
  rockets.active = Math.max(0, rockets.active - dt / TUNE.rocket.burn);
  if (input.rocket && rockets.left > 0 && rockets.active === 0) {
    rockets.left--;
    rockets.active = 1;
    rockets.x = lamp.pool.x;
    rockets.y = lamp.pool.y;
    w.emit('rocket', { x: rockets.x, y: rockets.y });
  }
}
