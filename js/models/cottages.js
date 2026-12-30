// The buildings of both towns: cottages, houses gable-on to the sea, net lofts and kirks. Each is made with the middle of
// its floor at the origin and the sea toward -Z. `win(more)` gives the moment a window lights: the win attribute of
// docs/CONTRACT.md, or -1 for a lamp that always burns, or null for a dark room.
import { ink, tint } from './kit.js';
import { INK } from './palette.js';
import { chimney, onFace, pitched, walls } from './houses.js';

// An unlit pane shows this colour as it is, so it is much darker than the lamp behind it will be.
const PANE = { ...tint(INK.window, 0.42), vary: 0.2 };
export const TOWN = {
  caul: { walls: [INK.limewash, INK.limewash, tint(INK.limewash, 0.88), ink('#c9b9a0', 0.09, 0.7, 0, 0.05), INK.granite], margin: INK.graniteDark, doors: [INK.red, INK.doorGreen, INK.tar, INK.oxblood], spire: true },
  stell: { walls: [INK.granite, tint(INK.granite, 1.12), INK.graniteDark, INK.limewash, INK.rockPale], margin: INK.limewash, doors: [INK.ochre, INK.doorGreen, INK.hullGrey, INK.tar], spire: false },
};

// A pane in its margin, on the wall being worked on; (x, y) is the middle of the sill.
function light(m, x, y, w, h, win, margin) {
  const a = w / 2, sheet = (e, z) => m.quad([x - a - e, y - e, z], [x + a + e, y - e, z], [x + a + e, y + h + e, z], [x - a - e, y + h + e, z]);
  m.ink = margin; sheet(0.1, 0.03);
  pane(m, win, () => sheet(0, 0.06));
}
function pane(m, win, lay) {
  m.win = win ?? -1; m.ink = win === null ? INK.windowDark : win < 0 ? INK.window : PANE;
  lay();
  m.win = -1;
}
function door(m, x, w, h, leaf, margin) {
  m.ink = margin; m.quad([x - w / 2 - 0.1, -0.1, 0.03], [x + w / 2 + 0.1, -0.1, 0.03], [x + w / 2 + 0.1, h + 0.12, 0.03], [x - w / 2 - 0.1, h + 0.12, 0.03]);
  m.ink = leaf; m.quad([x - w / 2, 0, 0.06], [x + w / 2, 0, 0.06], [x + w / 2, h, 0.06], [x - w / 2, h, 0.06]);
}
// A window in the seaward slope of a roof, t of the way up it.
function rooflight(m, x, t, { d, h, rise }, win) {
  const eave = 0.22, slope = rise / (d / 2), b = d / 2 + eave, low = h - eave * slope + 0.12, high = h + rise + 0.12, a = 0.26;
  const at = (u, v) => [x + u, low + (high - low) * v + 0.07, -b * (1 - v) - 0.03];
  pane(m, win, () => m.quad(at(a, t), at(-a, t), at(-a, t + 0.3), at(a, t + 0.3)));
}
const ROOF = { cols: 3, rows: 2, skew: null };

export function cottage(m, r, town, p, win, smoke) {
  const w = p.wide, d = p.d, h = p.tall ? r.range(2.9, 3.2) : p.byre ? 1.45 : r.range(1.75, 2.05), rise = p.byre ? 1 : r.range(1.2, 1.45), stone = r.pick(town.walls), dim = { d, h, rise };
  walls(m, w, d, h, rise, { ink: stone, base: 1.5 });
  pitched(m, w, d, h, rise, { ...ROOF, ink: tint(INK.slate, r.range(0.85, 1.25)) });
  if (p.byre) { onFace(m, 'n', w, d, () => door(m, 0, 0.8, 1.25, INK.plankDark, stone)); return; }
  const leaf = r.pick(town.doors), x = w * 0.29, off = r.pick([-0.12, 0, 0.12]);
  onFace(m, 'n', w, d, () => {
    door(m, off, 0.62, 1.35, leaf, town.margin);
    for (const s of [-1, 1]) light(m, s * x + off * 0.4, 0.62, 0.5, 0.72, win(), town.margin);
    if (p.tall) for (const s of [-1, 0, 1]) light(m, s * x, 1.95, 0.46, 0.62, win(0.02 + 0.05 * Math.abs(s)), town.margin);
  });
  for (const f of ['e', 'w']) onFace(m, f, w, d, () => { light(m, 0, h + 0.02, 0.44, 0.52, win(0.05), town.margin); if (r.chance(0.6)) light(m, 0.35, 0.7, 0.46, 0.66, win(0.01), town.margin); });
  if (!p.tall && r.chance(0.65)) rooflight(m, r.range(-0.8, 0.8), 0.34, dim, win(0.04));
  for (const s of r.chance(0.75) ? [-1, 1] : [r.pick([-1, 1])]) smoke.push(chimney(m, s * (w / 2 - 0.3), h + rise, 0, { w: 0.5, d: 0.66, h: 0.72, pots: r.chance(0.5) ? 2 : 1, ink: stone, sunk: 0.6 }));
}

// A house standing gable to the sea, out of the wind.
export function endOn(m, r, town, p, win, smoke) {
  const w = p.d, d = p.wide, h = r.range(1.9, 2.7), rise = r.range(1.35, 1.6), stone = r.pick(town.walls);
  m.at(0, 0, 0, { ry: Math.PI / 2 }, () => { // its own east gable now looks seaward
    walls(m, w, d, h, rise, { ink: stone, base: 1.5 });
    pitched(m, w, d, h, rise, { ...ROOF, ink: tint(INK.slate, r.range(0.85, 1.25)) });
    onFace(m, 'e', w, d, () => {
      door(m, -0.55, 0.6, 1.35, r.pick(town.doors), town.margin);
      light(m, 0.45, 0.62, 0.5, 0.72, win(), town.margin); light(m, 0, h - 0.05, 0.46, 0.6, win(0.04), town.margin);
      if (h > 2.4) light(m, 0.45, 1.72, 0.44, 0.5, win(0.02), town.margin);
    });
    for (const f of ['n', 's']) onFace(m, f, w, d, () => { light(m, 0.3, 0.75, 0.46, 0.62, win(0.03), town.margin); if (h > 2.4) light(m, -0.5, 1.6, 0.42, 0.5, win(0.07), town.margin); });
    smoke.push(chimney(m, -(w / 2 - 0.32), h + rise, 0, { w: 0.5, d: 0.66, h: 0.72, pots: 2, ink: stone, sunk: 0.6 }));
  });
}

// Tarred boards, a hoist under the gable, and nets inside.
export function netLoft(m, r, town, p, win) {
  const w = p.d, d = p.wide, h = 2.5, rise = 1.5;
  m.at(0, 0, 0, { ry: Math.PI / 2 }, () => {
    walls(m, w, d, h, rise, { ink: INK.tar, base: 0.6 });
    pitched(m, w, d, h, rise, { ...ROOF, ink: tint(INK.brick, 0.9), ridge: INK.tar });
    onFace(m, 'e', w, d, () => {
      door(m, 0, 1.3, 1.6, r.pick(town.doors), INK.plank); m.ink = INK.plankDark; m.quad([-0.45, 2.15, 0.05], [0.45, 2.15, 0.05], [0.45, 3.1, 0.05], [-0.45, 3.1, 0.05]);
      m.beam([0, 3.45, -0.3], [0, 3.45, 0.85], 0.16); m.ink = INK.hemp; m.rope([0, 3.4, 0.75], [0, 1.9, 0.75], 0.035);
    });
    for (const f of ['n', 's']) onFace(m, f, w, d, () => light(m, -0.6, 1.2, 0.5, 0.5, win(0.02), INK.plank));
  });
}

export function kirk(m, r, town, p, win) {
  const w = 5.4, d = 2.9, h = 2.4, rise = 2.0, stone = INK.granite, e = -p.side; // the tower stands at the far end of the lane
  walls(m, w, d, h, rise, { ink: tint(stone, 0.95), base: 1.7 });
  pitched(m, w, d, h, rise, { cols: 4, rows: 2, ink: INK.slate });
  const lancet = (x, y, k, late) => { m.ink = INK.limewash; m.poly([[x - 0.3 * k, y - 0.08, 0.03], [x + 0.3 * k, y - 0.08, 0.03], [x + 0.3 * k, y + 0.95 * k, 0.03], [x, y + 1.42 * k, 0.03], [x - 0.3 * k, y + 0.95 * k, 0.03]]); pane(m, win(late), () => m.poly([[x - 0.2 * k, y, 0.06], [x + 0.2 * k, y, 0.06], [x + 0.2 * k, y + 0.9 * k, 0.06], [x, y + 1.25 * k, 0.06], [x - 0.2 * k, y + 0.9 * k, 0.06]])); };
  for (const f of ['n', 's']) onFace(m, f, w, d, () => { for (let i = 0; i < 4; i++) lancet((i - 1.5) * 1.15, 0.7, 1, 0.02 * i); });
  onFace(m, e > 0 ? 'w' : 'e', w, d, () => lancet(0, 1.1, 1.5, 0.05));
  // The tower, its bell and its hat
  const x = e * (w / 2 + 0.72), T = 1.75, top = town.spire ? 4.7 : 5.2;
  m.ink = tint(stone, 1.05); m.box(x, -1.7, 0, T, top + 1.7, T, { top: [0.94, 0.94], skip: 'b' });
  m.ink = INK.graniteDark; m.box(x, top - 1.45, 0, T + 0.1, 0.14, T + 0.1); m.box(x, top - 0.02, 0, T + 0.16, 0.18, T + 0.16);
  m.at(x, 0, 0, () => { for (const f of ['n', 's', 'e', 'w']) onFace(m, f, T * 0.96, T * 0.96, () => { m.ink = INK.black; m.poly([[-0.3, top - 1.15, 0.05], [0.3, top - 1.15, 0.05], [0.3, top - 0.6, 0.05], [0, top - 0.3, 0.05], [-0.3, top - 0.6, 0.05]]); }); });
  m.at(x, 0, 0, () => onFace(m, 'n', T, T, () => { door(m, 0, 0.7, 1.5, r.pick(town.doors), INK.limewash); }));
  m.ink = INK.lead;
  if (town.spire) { m.lathe([[1.14, top + 0.15], [0.62, top + 1.25], [0, top + 5.2]], 8, { round: false, phase: Math.PI / 8, x }); }
  else m.lathe([[T * 0.76, top + 0.15], [0, top + 2.1]], 4, { round: false, phase: Math.PI / 4, x });
  const tip = top + (town.spire ? 5.1 : 2.05);
  m.ink = INK.brass; m.rope([x, tip - 0.2, 0], [x, tip + 0.75, 0], 0.04); m.beam([x - 0.3, tip + 0.62, 0], [x + 0.34, tip + 0.62, 0], 0.05, 0.24);
  // The kirkyard, on the seaward side
  for (let i = 0; i < 7; i++) { m.ink = i % 2 ? INK.graniteDark : INK.rockPale; m.box(-e * (w / 2 + 0.9 + 0.62 * (i % 3)), 0, 0.9 - 0.95 * Math.floor(i / 3), 0.36, 0.62, 0.14, { top: [0.9, 1], ry: 0.12 * ((i * 7) % 3 - 1) }); }
}
