// People and gulls. Deckhands are a few boxes; the ones seen close (keeper, wreckers) get a body, a face and a stance.
import { tint } from './kit.js';
import { INK } from './palette.js';

const COATS = [INK.coat, INK.oilskin, INK.shawl, INK.wool, tint(INK.coat, 1.5), tint(INK.hullBrown, 1.2)];
export const coat = (r) => r.pick(COATS);

// A standing hand, h tall, facing `ry` (0 = -Z). arm: 0 down, 1 raised, 2 both forward on a wheel or tiller.
export function hand(m, x, y, z, { h = 0.66, ry = 0, coat: c = INK.coat, hat = INK.black, arm = 0, lean = 0 } = {}) {
  m.at(x, y, z, { ry, rx: lean, s: h }, () => {
    m.ink = tint(c, 0.62);
    m.box(0, 0, 0, 0.3, 0.44, 0.22, { top: [1.05, 1.05], skip: 'tb' });
    m.ink = c;
    m.box(0, 0.4, 0, 0.38, 0.4, 0.27, { top: [0.78, 0.7], skip: 'b' });
    m.ink = INK.skin;
    m.box(0, 0.8, -0.01, 0.15, 0.15, 0.16, { skip: 'b' });
    m.ink = hat;
    m.box(0, 0.92, 0, 0.22, 0.09, 0.24, { top: [0.6, 0.6] });
    m.ink = tint(c, 0.85);
    if (arm === 1) m.beam([0.16, 0.74, 0], [0.34, 1.12, -0.06], 0.09);
    if (arm === 2) for (const s of [-1, 1]) m.beam([0.17 * s, 0.72, 0], [0.09 * s, 0.52, -0.32], 0.08);
  });
}

// Someone sitting in a blanket. s scales the whole bundle.
export function huddled(m, x, y, z, { s = 0.5, ry = 0, wrap = INK.shawl, hood = false } = {}) {
  m.at(x, y, z, { ry, s }, () => {
    m.ink = wrap;
    m.lathe([[0.42, 0], [0.4, 0.3], [0.2, 0.78], [hood ? 0.2 : 0.1, 0.86]], 6, { round: false });
    if (hood) { m.lathe([[0.2, 0.86], [0.17, 1.06], [0, 1.16]], 6, { round: false }); m.ink = INK.skin; m.box(0, 0.86, -0.16, 0.14, 0.15, 0.08); }
    else { m.ink = INK.skin; m.box(0, 0.8, -0.03, 0.2, 0.2, 0.2); m.ink = INK.black; m.box(0, 0.96, 0, 0.27, 0.11, 0.28, { top: [0.7, 0.7] }); }
  });
}

// A perched gull, facing ry.
export function gull(m, x, y, z, ry = 0, s = 0.34) {
  m.at(x, y, z, { ry, s }, () => {
    m.ink = INK.gull;
    const nose = [0, 0.55, -0.5], tail = [0, 0.5, 0.75], keel = [0, 0.2, 0], back = [0, 0.66, 0.02], l = [-0.24, 0.45, 0.05], r = [0.24, 0.45, 0.05];
    m.tri(nose, keel, l); m.tri(nose, r, keel); m.tri(tail, l, keel); m.tri(tail, keel, r);
    m.ink = INK.lead;
    m.tri(nose, l, back); m.tri(nose, back, r); m.tri(tail, back, l); m.tri(tail, r, back);
    m.ink = INK.gull; m.box(0, 0.58, -0.42, 0.2, 0.2, 0.24);
    m.ink = INK.ochre; m.beam([0, 0.66, -0.52], [0, 0.64, -0.74], 0.06);
    m.ink = INK.iron; m.beam([0, 0, 0.02], [0, 0.25, 0.02], 0.05);
  });
}
