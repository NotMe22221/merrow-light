// What lives under the rock, by Isa Muir, aged ten. Wax crayon on the back of a leaf from an exercise book, folded in eight.
import { h, s, newId } from './dom.js';

// Where each fin stands on its back, and which way it leans. There are too many.
const FINS = [[88, 205, -8], [122, 202, 0], [158, 212, 8], [196, 224, 6], [235, 231, -4], [272, 228, -12], [306, 216, -14]];

export function isaDrawing() {
  const wax = newId('wax');
  const crayon = (color, width, d, more = {}) => s('path', { d, stroke: color, 'stroke-width': width, fill: 'none', ...more });
  const art = s('svg.crayon', { viewBox: '0 0 480 330', role: 'img', 'aria-label': 'A child’s drawing in crayon. A long green creature with too many fins lies curled under a striped lighthouse. It is smiling. Somebody waves from the lamp room.' },
    s('defs', s('filter', { id: wax, x: '-5%', y: '-5%', width: '110%', height: '110%' },
      s('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.035, numOctaves: 2, seed: 4, result: 'wander' }),
      s('feDisplacementMap', { in: 'SourceGraphic', in2: 'wander', scale: 5, result: 'line' }),
      s('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.55 0.75', numOctaves: 2, seed: 9 }),
      s('feColorMatrix', { values: '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -3.4 2.6', result: 'grain' }),
      s('feComposite', { in: 'line', in2: 'grain', operator: 'in' }))),
    s('g', { filter: `url(#${wax})`, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
      // The sun is out, and so are the stars.
      crayon('#d9a21b', 7, 'M42 40C54 28 70 38 64 52 58 64 38 60 42 42M44 48C52 40 58 44 60 50M34 28 26 20M54 22V10M76 32 86 24M78 54 90 58M56 72V84M30 60 18 66'),
      crayon('#d9a21b', 4, 'M150 34 158 42M158 34 150 42M214 58 221 65M221 58 214 65M456 40 463 47M463 40 456 47'),
      // The light goes a long way.
      crayon('#e7c23a', 9, 'M330 62C280 74 230 92 186 118M332 70C290 92 262 108 236 128', { opacity: 0.75 }),
      // Geordie Rennie, who has seen the top.
      crayon('#7a3f22', 7, 'M88 140C98 156 128 156 140 140 122 142 104 142 88 140M100 148H130'), crayon('#33302e', 4, 'M114 138V98'), crayon('#c4452f', 6, 'M118 102C128 112 134 122 136 132H118ZM122 114 130 126'),
      crayon('#33302e', 3.5, 'M98 138V128M98 124C93 124 93 117 98 117 103 117 103 124 98 124M98 130 90 124'),
      // The sea, on top of it all.
      crayon('#2f6fa8', 7, 'M8 158C24 146 38 168 56 156 74 146 88 168 108 158 128 148 142 168 160 158 178 148 192 168 212 158 230 148 246 168 264 158 280 150 292 164 304 160'),
      crayon('#2f6fa8', 6, 'M426 160C440 150 452 168 474 156M12 178C30 170 40 184 58 176M446 182C456 176 464 184 474 178'),
      crayon('#6fa3c8', 7, 'M10 308C40 296 60 318 96 304M130 312C160 300 190 320 226 306M392 306C420 296 446 316 472 302M20 262C30 256 40 266 52 260M430 252C444 246 456 258 470 250'),
      // The rock, and the tower on it.
      crayon('#6d6a63', 13, 'M306 164C318 152 332 160 344 152 360 160 380 150 396 158 410 158 424 168 432 176M314 176C340 168 372 182 416 178M322 190C346 184 380 196 408 190'),
      crayon('#c4452f', 13, 'M338 142 376 142M340 116 374 116M342 92 372 92M339 136 375 137'), crayon('#33302e', 5, 'M332 150 342 76H372L382 150M336 76H378M344 74V52H370V74M340 52H374L357 34Z'),
      crayon('#e7c23a', 8, 'M349 66H364M350 60H363'), crayon('#33302e', 3.5, 'M357 72V62M357 58.5A3.4 3.4 0 1 1 357.1 58.5M357 65 366 57'),
      // It.
      s('g', { transform: 'translate(0 13)' },
        crayon('#1f6b57', 6, FINS.map(([x, y, lean]) => `M${x - 10} ${y}L${x + lean} ${y - 32} ${x + 11} ${y}`).join('')),
        crayon('#2f8f74', 36, 'M54 236C92 206 126 214 162 226 206 242 246 250 288 236 318 226 336 218 356 218'),
        crayon('#2f8f74', 50, 'M356 220 368 219'),
        crayon('#57b392', 14, 'M66 240C100 219 128 227 160 238 206 254 250 260 290 247 314 239 326 234 340 233', { opacity: 0.85 }),
        crayon('#2f8f74', 9, 'M56 238C40 226 28 214 16 212 22 226 28 238 40 244 28 252 20 262 18 274 34 272 48 262 58 248'),
        crayon('#1f6b57', 5, 'M44 224C92 187 126 196 162 208 206 224 246 231 288 218 312 210 326 200 346 195 374 190 396 200 395 222 394 246 372 249 348 246 326 243 308 254 284 258 256 265 230 264 204 257 180 250 160 242 138 236 112 230 86 240 58 256'),
        crayon('#26302e', 5, 'M350 230C356 240 376 241 384 229M356 213 356.2 213M379 212 379.2 212'), crayon('#26302e', 3.4, 'M350 205 347 199M356 203V197M376 202 377 196M382 204 386 199'),
        crayon('#c4452f', 7, 'M344 227 345 227M391 225 391.5 225', { opacity: 0.75 }),
        crayon('#8a8577', 6, 'M110 224 112 225M142 229 144 230M198 246 200 247M228 252 230 253M264 251 266 252'))));
  return h('figure.crayon-sheet', art, h('p.hand.by-isa', { 'aria-hidden': 'true' }, 'What lives under your rock'));
}
