// Everything on the sheet that says something: names, the light and its particulars, the compass, the scale.
import { TAU, clamp, rng } from '../core/math.js';
import { HAVENS, STACK_NAMES, printed } from './place.js';
import { INK, MILE, PAPER, ROSE, px, py } from './draw.js';

export const FACE = 'Besley, Clarendon, Rockwell, Georgia, serif';
const ink = (a) => `rgb(22 35 43 / ${a})`;

// One line of type, with the engraving cleared away behind it.
function say(ctx, text, x, y, { size = 13, weight = 500, italic = false, align = 'center', space = 0, alpha = 1, clear = 3.5, ground = 'rgb(209 224 222 / .82)' } = {}) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size.toFixed(1)}px ${FACE}`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${space}px`;
  if (clear) { ctx.lineJoin = 'round'; ctx.lineWidth = clear * 2; ctx.strokeStyle = ground; ctx.strokeText(text, x, y); }
  ctx.fillStyle = ink(alpha);
  ctx.fillText(text, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

// Where all the type goes. Each name has the places it may stand, best first, and one that fits nowhere is left off, as it would be on
// any chart drawn small. Soundings and the keeper's own writing keep clear of what is found here.
let ruler = null;
const laid = new WeakMap();
export function layout(view) {
  let found = laid.get(view);
  if (!found) laid.set(view, (found = lay(view)));
  return found;
}

function lay(view) {
  ruler ??= document.createElement('canvas').getContext('2d');
  const { s } = view, u = clamp(s / 2.9, 0.86, 1.5), full = [], type = [], X = (x) => px(view, x), Y = (y) => py(view, y);
  const clear = ([x, y, w, h], by) => full.every(([a, b, c, d]) => x > a + c + by || x + w < a - by || y > b + d + by || y + h < b - by);
  const inside = ([x, y, w, h]) => x > view.x0 + 5 && x + w < view.x1 - 5 && y > view.y0 + 4 && y + h < view.y1 - 4;
  // places: [x, y, align], y being the line it stands on. must: put it in the first place rather than leave it off.
  const put = (text, set, places, must = false, by = 3) => {
    ruler.font = `${set.italic ? 'italic ' : ''}${set.weight} ${set.size.toFixed(1)}px ${FACE}`;
    const w = ruler.measureText(text).width + (set.space || 0) * text.length, spots = places.map(([x, y, align = 'center']) => ({ x, y, align, box: [align === 'left' ? x : align === 'right' ? x - w : x - w / 2, y - set.size * 0.78, w, set.size] }));
    const spot = spots.find(({ box }) => inside(box) && clear(box, by)) || (must && spots[0]);
    if (spot) { type.push({ text, x: spot.x, y: spot.y, set: { ...set, align: spot.align } }); full.push(spot.box); }
  };

  const R = ROSE.r * s;
  full.push([X(ROSE.x) - R, Y(ROSE.y) - R * 1.32, R * 2, R * 2.32], [X(-13), Y(13), 26 * s, 26 * s], [X(8), Y(20), 11 * s, 16 * s]);
  const rock = printed.hazards.filter((z) => z.kind !== 'land').map((z) => ({ id: z.id, x0: Math.min(...z.blobs.map((b) => b.x - b.r)), x1: Math.max(...z.blobs.map((b) => b.x + b.r)), y0: Math.min(...z.blobs.map((b) => b.y - b.r)), y1: Math.max(...z.blobs.map((b) => b.y + b.r)) }));
  for (const z of rock) if (z.id in SIDES) full.push([X(z.x0), Y(z.y1), (z.x1 - z.x0) * s, (z.y1 - z.y0) * s]);
  for (const hv of HAVENS) full.push([X(hv.x) - 16 * u, Y(hv.y) - 13 * u, 42 * u, 27 * u]);

  for (const hv of HAVENS) put(hv.id === 'caul' ? 'Port Caul' : 'Stell', { size: 17 * u, weight: 700, clear: 4 }, [[X(hv.x) + (hv.id === 'stell' && s < 2.3 ? 10 * u : 0), Y(hv.y) - 19 * u]], true);
  put('Merrow Light', { size: 15.5 * u, weight: 700 }, [[X(0), Y(-15.5) + 9 * u]], true);
  if (s > 2.4) put('Rev. White, 118 feet, visible 20 miles', { size: Math.max(12, 12 * u), weight: 400, italic: true }, [0, -6, -12, -18, -26].map((d) => [X(0) + d * u, Y(-15.5) + 25 * u]), false, 4);
  put('Merrow Reef', { size: 19 * u, weight: 500, italic: true, clear: 0, alpha: 0.86 }, [[X(-8.5), Y(96) - u]], true);
  put('position doubtful', { size: Math.max(12, 12.5 * u), weight: 400, italic: true, clear: 0, alpha: 0.86 }, [[X(-8.5), Y(96) + 14 * u]], true);
  put('The Sound', { size: 25 * u, weight: 400, italic: true, space: 7 * u, alpha: 0.68, clear: 0 }, [[X(-7), Y(157)]], true);
  for (const z of rock) if (z.id in SIDES) {
    const size = Math.max(13, 13.5 * u), mid = X((z.x0 + z.x1) / 2), level = Y((z.y0 + z.y1) / 2) + size * 0.35;
    const side = { below: [mid, Y(z.y0) + size + 1], above: [mid, Y(z.y1) - 6], right: [X(z.x1) + 5, level, 'left'], left: [X(z.x0) - 5, level, 'right'] };
    put(STACK_NAMES[z.id], { size, weight: 600, italic: true }, SIDES[z.id].map((k) => side[k]), true, 2);
  }
  // The scale of miles goes to the left of the light, as near to it as there is room.
  const m = MILE * s, bar = [-64, -70, -76, -82].map((x) => [X(x), Y(-14) - 27 * u, m * 5, 32 * u]).find((box) => clear(box, 7) && inside(box));
  if (bar) full.push(bar);
  for (const [text, x, y] of [['Caul Head', -106, 80], ['Stell Point', 103, 100], ['The Nab', -106, 25], ['The Ness', 106, 36]]) put(text, { size: Math.max(13, 13 * u), weight: 500, italic: true, clear: 4, ground: 'rgb(220 230 226 / .92)' }, [0, 6, -6].map((d) => [X(x - Math.sign(x) * d), Y(y)]));
  return { full, type, bar, u };
}
// On which side of a stack its name goes for choice.
const SIDES = { tooth: ['below', 'right', 'above', 'left'], deacon: ['right', 'below', 'above', 'left'], 'long-meg': ['above', 'right', 'below', 'left'], bairn: ['below', 'right', 'above', 'left'] };

export function words(ctx, view) {
  const { type, bar, u } = layout(view);
  ctx.save();
  for (const { text, x, y, set } of type) say(ctx, text, x, y, set);
  for (const hv of HAVENS) anchor(ctx, px(view, hv.x) - 9 * u, py(view, hv.y) + 5 * u, 1.25 * u);
  star(ctx, view, u * 1.15);
  rose(ctx, view);
  if (bar) scale(ctx, view, bar[0], u);
  ctx.restore();
}

// Good holding ground.
function anchor(ctx, x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.strokeStyle = ink(0.95); ctx.lineWidth = 1.25; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -8, 1.7, 0, TAU); ctx.moveTo(0, -6.3); ctx.lineTo(0, 4.5); ctx.moveTo(-3.4, -4); ctx.lineTo(3.4, -4); ctx.moveTo(-5.6, 0.2); ctx.quadraticCurveTo(-4.6, 4.4, 0, 4.7); ctx.quadraticCurveTo(4.6, 4.4, 5.6, 0.2); ctx.moveTo(-7, 1.8); ctx.lineTo(-5.7, -0.4); ctx.lineTo(-3.9, 1.3); ctx.moveTo(7, 1.8); ctx.lineTo(5.7, -0.4); ctx.lineTo(3.9, 1.3);
  ctx.stroke(); ctx.restore();
}

// The reef itself was engraved once, and has been rubbed out so often that only the name is left, and the ghosts of a few of the
// places it has been.
export function worn(ctx, view) {
  const x = px(view, 0), y = py(view, 95), { s } = view, r = rng(1861);
  ctx.save();
  const soft = ctx.createRadialGradient(x, y, 0, x, y, 46 * s);
  soft.addColorStop(0, 'rgb(228 237 234 / .7)'); soft.addColorStop(0.6, 'rgb(226 236 233 / .5)'); soft.addColorStop(1, 'rgb(224 235 232 / 0)');
  ctx.fillStyle = soft; ctx.fillRect(x - 46 * s, y - 46 * s, 92 * s, 92 * s);
  ctx.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const from = r.range(0, TAU), long = r.range(0.6, 1.2), out = r.range(26, 36), n = Math.round(long * 5);
    for (let i = 0; i <= n; i++) { // a stone at a time, each as somebody rubbed it out
      const a = from + (long * i) / n, d = out + r.range(-1.2, 1.2), X = x + Math.sin(a) * d * s, Y = y - Math.cos(a) * d * s;
      ctx.strokeStyle = `rgb(70 66 74 / ${r.range(0.05, 0.12).toFixed(3)})`; ctx.lineWidth = r.range(1.2, 2.6);
      ctx.beginPath(); ctx.ellipse(X, Y, r.range(2.6, 4.4) * s, r.range(2, 3.2) * s, a, 0, r.range(4, 6.6)); ctx.stroke();
    }
  }
  ctx.restore();
}

function star(ctx, view, k) {
  const x = view.ox, y = view.oy;
  // The flare is coloured by hand, as it is on every chart: one stroke of red leaning out from the star.
  ctx.save(); ctx.translate(x, y); ctx.rotate(0.9);
  ctx.beginPath(); ctx.moveTo(0, -4 * k); ctx.bezierCurveTo(-3 * k, -14 * k, -10.5 * k, -30 * k, -5.6 * k, -40 * k); ctx.bezierCurveTo(-3 * k, -45 * k, 3 * k, -45 * k, 5.6 * k, -40 * k); ctx.bezierCurveTo(10.5 * k, -30 * k, 3 * k, -14 * k, 0, -4 * k); ctx.closePath();
  const wash = ctx.createLinearGradient(0, 0, 0, -44 * k);
  wash.addColorStop(0, 'rgb(200 58 38 / .92)'); wash.addColorStop(0.6, 'rgb(208 66 46 / .7)'); wash.addColorStop(1, 'rgb(200 58 38 / .82)');
  ctx.fillStyle = wash; ctx.fill();
  ctx.restore();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = (i % 2 ? 2.9 : 7.4) * k; ctx[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * r, y - Math.cos(a) * r); }
  ctx.closePath();
  ctx.lineJoin = 'miter'; ctx.lineWidth = 3; ctx.strokeStyle = PAPER; ctx.stroke();
  ctx.fillStyle = INK; ctx.fill();
  ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(x, y, 1.25 * k, 0, TAU); ctx.fill();
}

function rose(ctx, view) {
  const x = px(view, ROSE.x), y = py(view, ROSE.y), R = ROSE.r * view.s;
  const ring = (r, w, a) => { ctx.lineWidth = w; ctx.strokeStyle = ink(a); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); };
  ctx.save();
  ctx.fillStyle = 'rgb(214 227 225 / .5)'; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
  ring(R, 1.1, 0.9); ring(R - 2.2, 0.5, 0.8); ring(R * 0.86, 0.5, 0.75); ring(R * 0.7, 0.5, 0.6); ring(R * 0.27, 0.5, 0.7);
  const tick = (a, r0, r1, w, alpha) => { ctx.lineWidth = w; ctx.strokeStyle = ink(alpha); ctx.beginPath(); ctx.moveTo(x + Math.sin(a) * r0, y - Math.cos(a) * r0); ctx.lineTo(x + Math.sin(a) * r1, y - Math.cos(a) * r1); ctx.stroke(); };
  const every = R > 44 ? 72 : 36;
  for (let i = 0; i < every * 2; i++) { const a = (i / (every * 2)) * TAU, big = i % 6 === 0; tick(a, R - 2.2, big ? R * 0.86 : i % 2 ? R - 2.2 - R * 0.045 : R - 2.2 - R * 0.075, big ? 0.7 : 0.45, 0.85); }
  const out = -0.34; // the compass has never agreed with the chart: variation, nineteen and a half degrees west
  for (let i = 0; i < 32; i++) tick(out + (i / 32) * TAU, R * 0.7, R * (i % 4 ? 0.665 : 0.62), 0.5, 0.75);
  // Points: half of each in black, half left white.
  const point = (a, long, wide, dark = 1) => {
    const tip = [x + Math.sin(a) * long, y - Math.cos(a) * long];
    for (const side of [-1, 1]) {
      const b = a + side * (Math.PI / 4), c = [x + Math.sin(b) * wide, y - Math.cos(b) * wide];
      ctx.beginPath(); ctx.moveTo(...tip); ctx.lineTo(...c); ctx.lineTo(x, y); ctx.closePath();
      ctx.fillStyle = side > 0 ? ink(dark) : '#dbe7e5'; ctx.fill();
      ctx.lineWidth = 0.6; ctx.strokeStyle = ink(0.95); ctx.lineJoin = 'miter'; ctx.stroke();
    }
  };
  for (let i = 0; i < 8; i++) point(((i + 0.5) / 8) * TAU, R * 0.44, R * 0.085, 0.8);
  for (let i = 0; i < 4; i++) point(((i + 0.5) / 4) * TAU, R * 0.6, R * 0.125, 0.92);
  for (let i = 0; i < 4; i++) point((i / 4) * TAU, R * 0.84, R * 0.155);
  // North has a lily on it.
  ctx.translate(x, y - R - 1.5); const k = R / 60; ctx.scale(k, k);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.quadraticCurveTo(5.2, -9.5, 1.7, -3.4); ctx.quadraticCurveTo(4.2, -11.4, 9, -9.2); ctx.quadraticCurveTo(11.4, -6.8, 8.4, -4.4); ctx.quadraticCurveTo(8.4, -7.4, 6, -6.4); ctx.quadraticCurveTo(3.8, -4.8, 3.6, -2.2); ctx.lineTo(1.3, -2.2); ctx.lineTo(1.7, 1.5);
  ctx.lineTo(-1.7, 1.5); ctx.lineTo(-1.3, -2.2); ctx.lineTo(-3.6, -2.2); ctx.quadraticCurveTo(-3.8, -4.8, -6, -6.4); ctx.quadraticCurveTo(-8.4, -7.4, -8.4, -4.4); ctx.quadraticCurveTo(-11.4, -6.8, -9, -9.2); ctx.quadraticCurveTo(-4.2, -11.4, -1.7, -3.4); ctx.quadraticCurveTo(-5.2, -9.5, 0, -17);
  ctx.fill();
  ctx.restore();
}

function scale(ctx, view, x0, u) {
  const m = MILE * view.s, y = py(view, -14), tall = 4.6 * u;
  ctx.save();
  say(ctx, 'Nautical miles', x0 + m * 2.5, y - 16 * u, { size: Math.max(12, 12.5 * u), weight: 500, italic: true });
  ctx.fillStyle = 'rgb(222 233 231 / .9)'; ctx.fillRect(x0, y, m * 5, tall);
  ctx.fillStyle = INK; ctx.strokeStyle = INK;
  for (let i = 0; i < 5; i++) {
    if (i === 0) for (let q = 0; q < 4; q++) ctx.fillRect(x0 + (m * q) / 4, y + (q % 2 ? tall / 2 : 0), m / 4, tall / 2);
    else ctx.fillRect(x0 + m * i, y + (i % 2 ? tall / 2 : 0), m, tall / 2);
  }
  ctx.lineWidth = 0.8; ctx.strokeRect(x0, y, m * 5, tall);
  for (let i = 0; i <= 5; i++) say(ctx, String(i), x0 + m * i, y - 3.5 * u, { size: Math.max(11, 11 * u), weight: 500, clear: 0 });
  ctx.restore();
}
