# Merrow Light: build contract

A browser game. You are the relief keeper of a lighthouse. You aim the lamp by hand; where the beam burns, the sea
keeps glowing for a while; ships follow the glow. Paint safe routes home through the reefs for twelve nights.

**The one idea: everything in the dark follows the light.** Ships do. Smugglers do. The thing under the reef does.
Never add a mechanic that breaks this sentence.

Ships as an artifact on claude.ai: plain ES modules, no build step, no minifying. three.js 0.180.0 through the import
map (CDN), everything else is ours. No image, audio or model files: all geometry, texture and sound is made in code.

## Ownership (edit only your own files; ask by message if you need a change elsewhere)

| Path | Owner | What |
| --- | --- | --- |
| `js/core/*`, `js/main.js`, `index.html`, `js/content/story.js`, `js/content/tasks.js`, `js/content/shiptypes.js`, `tools/{serve,browser,shot}.mjs`, `docs/*` | lead | shared foundations, story, glue |
| `js/sim/*`, `tests/sim*.mjs`, `tools/bots.mjs` | sim | rules, ships, creature, bots |
| `js/render/*`, `dev/render.html` | render | ocean, sky, beam, glow, weather, post, camera |
| `js/models/*`, `dev/models.html` | models | procedural geometry |
| `js/audio/*`, `dev/audio.html` | audio | ambience, effects, score |
| `js/ui/*`, `css/ui.css`, `dev/ui.html` | ui | every screen and the HUD |
| `js/content/nights.js`, `js/content/endless.js` | levels | charts and arrivals |

`js/core`, `js/sim` and `js/content` must import cleanly in Node (no DOM, no three.js, no `Math.random`, no `Date`).

## Space

* **Sim space** is flat 2D. `x` = east (screen right), `y` = north (away from the camera). The lighthouse is at (0, 0).
  The field is `FIELD` in `js/core/const.js`: x -100..100, y -30..200.
* **Headings** are nautical radians: 0 = north, positive clockwise, east = +PI/2. `vx = sin(h) * v`, `vy = cos(h) * v`.
* **Render space** (three.js): `(x, height, -y)`. Models point their bow at **-Z**, waterline at y = 0, and are placed with
  `rotation.y = -heading`.
* **The world is rounded.** `bendDrop(x, y)` in `js/core/bend.js` says how far the sea sinks at a point. Every vertex
  shader applies `bendWorld()` to its world position. The sim knows nothing about it. `pickSea()` inverts it for the pointer.
* **Waves**: `js/core/waves.js` gives one height function in JS and GLSL. Vertical displacement only.
* **Rocks**: `js/core/field.js` gives signed distance to every shoreline. The drawn shoreline and the collision shoreline
  are the same function. Models must fit that contour (within 0.4 units); never invent a different outline.
* **Lamp shadows**: `field.occ` (1024 bearings, two dark intervals each) is used by the sim for painting and by the
  renderer for lighting. Same table, same shadow.

## State (made by the sim, read by everyone, written by nobody else)

```js
state = {
  t: 0, duration: 200, clock: 0,          // seconds since dusk, length, t/duration 0..1
  phase: 'dusk'|'night'|'dawn'|'over',    // first 8 s, main part, last 14 s, finished
  night,                                  // the night definition (below)
  field,                                  // createField(night)
  lamp: {
    x: 0, y: 0, h: 36,
    aim: {x, y},                          // where the keeper points (clamped to reach)
    pool: {x, y},                         // where the light really lands, after the lamp's inertia and rock faces
    bearing, range,                       // of the pool, from the lamp
    radius,                               // pool radius, about 6.5
    reach,                                // furthest the pool may go tonight
    burn: 0..1,                           // shutter: 0 dim, 1 burning (smoothed)
    pressure: 0..1, starved: false,       // burning costs pressure; starved until it recovers
    blocked: false,                       // the pool sits on a rock face, nothing is painted
    sweep: false,                         // idle: the lamp turns by itself
  },
  strokes: [{ id, pts: [{x, y, t}], open: true, claimed: [shipId] }],   // pts about 1.5 apart; t = when painted
  glowLife: 14,                           // seconds a painted point stays alive
  ships: [Ship], boats included (kind 'lifeboat')
  seen: { [hazardId]: 0..1 },             // how recently the lamp showed each hazard
  weather: { sea, windDir, windSpeed, gust, fog, rain, snow, lightning, moon, aurora },   // all 0..1 except windDir
  currents: [{x, y, r, dir, speed}], whirls: [{x, y, r, strength, spin}],
  banks: [{x, y, r, density}],            // moving fog banks
  ice: [{id, x, y, r, rot, melt: 0..1}],
  wreckers: [{id, x, y, lit: 0..1, fear: 0..1}],   // false lights on the shore
  creature: null | { x, y, heading, speed, segs: [{x, y}], depth: 0..1, mode, call: 0..1, hurt: 0..1 },
  horn: { ready: true, cool: 0..1, active: 0..1, level: 0|1|2 },   // cool 1 = just used, 0 = ready; level 0 = not repaired yet
  rockets: { left: 0, active: 0..1, x, y },   // a rocket lights the whole sea
  tally: { due, home, lost, ownPort, soulsHome, soulsLost, allow },
  ledger: [{ id, name, kind, from, to, souls, cargo, outcome: null|'home'|'diverted'|'lost'|'late', t }],
  done: null | { result: 'dawn'|'failed', ... }
}

Ship = {
  id, kind, name, cargo, souls, to: 'caul'|'stell'|'sea'|'rock',
  x, y, heading, speed, len, beam, mast,
  mode: 'approach'|'follow'|'hold'|'hove'|'aground'|'struck'|'sinking'|'home'|'gone',
  stroke: strokeId|null, s: 0,            // which glow she follows and how far along it
  hull, hullMax, lit: 0..1,               // lit = the beam is on her now
  danger: 0..1,                           // 1 = about to strike something
  hail: 0..1,                             // 1 just after a stroke is begun on her, fades: ring a bell, flare her lantern
  dark: false, ghost: false, mail: false,
  sink: 0..1,                             // progress of sinking
  fade: 0..1,                             // 1 visible, falls to 0 as she leaves the field or enters a haven
  wake: [{x, y, t}],                      // recent stern positions, newest last, up to 40
  heel: -1..1, cold: 0..1 (lifeboats: 1 = out of time)
}
```

## Night definition (`js/content/nights.js`)

```js
{
  id: 3, date: '27 December 1899', title: 'Fog', duration: 210, seed: 27,
  look: 'clear'|'overcast'|'fog'|'rain'|'storm'|'aurora'|'ice'|'dead'|'last',   // renderer picks light and colour from this
  weather: { sea: 0.2, windDir: 0.6, windSpeed: 0.3, fog: 0.5, rain: 0, snow: 0, moon: 0.4, aurora: 0 },
  sight: 0.2,                       // how well crews see rocks unaided, 0..1
  havens: [{ id: 'caul', x: -78, y: 46, r: 8, face: -1.4 }],   // face = heading INTO the harbour
  hazards: [{ kind: 'stack', at: [[x, y, r, h], ...] }, { kind: 'reef', at: [[x, y, r], ...] }, ...],
  arrivals: [{ t: 4, kind: 'smack', from: [x, y], to: 'caul', name?, souls?, cargo?, mail? }],
  allow: 2,                         // ships that may be lost before the night is failed
  currents, whirls, banks, ice, wreckers, creature,   // optional starting contents, same shapes as state
  script: [{ t: 60, type: 'lightning' }, { t: 90, type: 'gust', dir, power }, { t: 110, type: 'creature', do: 'pass' }, { t: 105, type: 'midnight' }],
  teach: [{ when: 't:2', text: '...' }, { when: 'enter:1' }, { when: 'lose:1' }, { when: 'home:1' }, { when: 'starve' }],
}
```

## Events (`sim.events`, drained every frame by main, then handed to view, audio and ui)

`{ type, t, ...data }`. Types:
`ship:enter {id}`, `ship:hail {id}`, `ship:follow {id}`, `ship:lose {id}`, `ship:danger {id}`, `ship:strike {id,x,y,damage,hazard}`,
`ship:collide {a,b,x,y}`, `ship:aground {id}`, `ship:refloat {id}`, `ship:sink {id,x,y}`, `ship:home {id,haven,own,souls}`,
`ship:lost {id}`, `boat:launch {id,souls,x,y}`, `boat:home {id,souls}`, `boat:lost {id,souls}`,
`lamp:open`, `lamp:shut`, `lamp:starve`, `lamp:recover`, `stroke:start {id,x,y}`, `stroke:point {id,x,y,n}`, `stroke:end {id}`,
`rock:seen {id,x,y}`, `horn {level}`, `rocket {x,y}`, `lightning {x,y,power}`, `gust {dir,power}`,
`wrecker:light {id,x,y}`, `wrecker:scare {id,x,y}`, `ice:hit {id,x,y}`,
`creature:surface {x,y}`, `creature:dive {x,y}`, `creature:call {x,y}`, `creature:answer {x,y}`, `creature:shove {id,x,y}`, `creature:scrape {x,y}`, `creature:gate {n}`, `creature:free`,
`ghost:appear {id}`, `ghost:again {id}`, `ghost:home {id}`,
`midnight`, `firework {x,y,color}`, `teach {text}`, `phase {phase}`, `night:end {result}`

## Module interfaces

```js
// js/sim/sim.js
createSim({ night, loadout, seed, difficulty }) -> {
  state, events,                         // events: array, the caller empties it
  step(dt, input),                       // call with STEP (1/60). input: { aimX, aimY, burn, horn, rocket, idle }
}                                        // horn / rocket are edges: true for one step. idle = no pointer: lamp sweeps
// js/sim/bot.js
createBot({ skill: 0..1, seed, hand?: { swing, drag } }) -> { think(state, dt) -> input }

// js/render/view.js
createView(canvas, { quality: 'low'|'mid'|'high'|'auto', reducedMotion, calmFlashes }) -> {
  setNight(night, field),                // build the chart; may take up to ~1 s
  setSafeArea({ top, right, bottom, left }),  // CSS px covered by HUD: keep the field inside the rest
  resize(cssWidth, cssHeight, dpr),
  render(state, dt, { mode, time, film }),     // mode: 'watch' | 'title' | 'dusk' | 'dawn' | 'day' | 'ending'. film: hold the camera dead still
  event(ev),                             // one-shot visuals for sim events
  pick(cssX, cssY) -> {x, y} | null,     // pointer to sim position on the sea
  project(x, y, h) -> { x, y, scale, visible },   // sim position to css px; scale = css px per world unit there
  setHover({ shipId, x, y, active }),    // which ship is under the pointer, for the ring drawn on the water
  setOptions({ quality, reducedMotion, calmFlashes }), stats, dispose()
}
// js/models/index.js  (geometry only; the renderer owns materials)
buildLighthouse(), buildShip(kind, seed), buildFlag(shape), buildHazard(hazard, field, opts), buildVillage(haven, field, seed),
buildPier(haven), buildBuoy(), buildIce(seed), buildWrecker(seed), buildCreature()
// js/audio/audio.js
createAudio() -> { unlock(), setVolumes({master, music, sfx, ambience}), scene(name, data), update(dt, state), event(ev), ui(name), suspend(), resume(), duck(on), key(midi, down, dead), answer('glass'|'under'|'close'), stream() }
                                        // suspend/resume: hidden tab. duck: the pause menu (world far off, interface sounds as usual)
// js/ui/ui.js
createUI(root, hooks) -> { show(screen, data), update(dt, state, view), event(ev), teach(text), toast(text), safeArea(), dispose() }
// js/table/table.js  (the chart table: players draw their own night; covers the whole window, js/game/flow.js opens it from the title)
createTable(root, { onPlay(night), onClose(), onSound(name), library }) -> { open({ kept, chart? }), close(), current(), dispose() }
// js/game/film.js  (the night just played, run again in about twenty seconds with every light leaving its trail)
createCinema({ view, audio, stage, sea }) -> { open({ night, sim, reel, caption, copy }), frame(dt), close(), seconds, file() }
// js/game/host.js  (what the artifact's host offers, each part optional)
createHost() -> { canSave, saveFile(data, filename), savePicture(canvas, filename), board: { read(day), write(day, result) }, library: { read(), pin(title, code) } }
```

A game of any kind is one *scene*: `campaign`, `replay` (an old night again, from the ledger), `endless`, `daily`, `chart` (drawn by the player) or `title`.

```js
// what the interface may call
hooks = { onStart('new'|'continue'|'endless'|'daily'), onBeginWatch, onHorn, onRocket, onPause, onResume, onRestart, onQuit, onCarryOn,
  onTask(id), onPlace(id), onCloseReading, onKey(midi, down), onSign(name), onEndDay, onSetting(key, value) [master music sfx ambience quality difficulty calmFlashes reducedMotion plainLog largeText alwaysNames latch], onOpen('title'|'settings'|'ledger'|'pause'|'table'), onReplay(n), onFilm(), onFilmClose(), onBoard(), onSound(name) }
```

**The night again.** `dawn`, `endlessOver` and `ending` carry `film: true` when the night can be seen again: offer it, and call `onFilm()`. The page
`film` is then `{ title, line, seconds, over, keep }`: the sea and its trails are already moving underneath, so it draws only the two lines (the same words
are written into the saved file, bottom left: title in the hand, line in print) and a way back (`onFilmClose()`, also Escape). When `over` it may offer to
keep it: `keep` is null, or a function to call from the click, resolving to `'saved' | 'declined' | 'failed'`. A page shown with `again: true` has been read
already and must not write itself out a second time. Audio gets `scene('film', { night, look, seconds })`, then `update` and `event` from a simulation
running about ten times too fast.

### Geometry attributes (models to renderer)

Every part is an indexed or non-indexed `BufferGeometry` with `position`, `normal`, and
* `color` (vec3): albedo, linear.
* `aux` (vec4): x = emissive 0..1 (lit window, lantern, brazier), y = gloss 0..1 (wet rock .7, painted hull .4, canvas 0),
  z = flutter weight 0..1 (free edge of a sail or flag = 1), w = snow 0..1 (how much snow may lie here if the face points up).
* villages also carry `win` (float 0..1) on window vertices, else -1: a window is lit when `win < uLit`. Each ship brought home raises `uLit`.

Builders return `{ parts: [{ name, geometry, material: 'solid'|'glass'|'glow'|'line', pivot?: [x,y,z] }], anchors: {...}, size: {...} }`.
Ship anchors: `mast` (masthead lantern), `flag`, `bow`, `stern`, `funnel` (or null), `ports` (cabin light positions), all `[x, y, z]`.
Merge into as few parts as possible: one `solid` part for a ship is ideal.

## Quality bar

* 60 fps on a mid laptop's integrated GPU at 1440x900, and playable on a phone. The renderer adapts its resolution.
* No console errors or warnings. `node --check` clean. No dead code, no TODOs, no placeholder text.
* Comments explain why, briefly. Plain names. Modules under about 700 lines; split by concern.
* Everything is deterministic from the night's seed except pure eye candy.

## Working locally

* `node tools/shot.mjs dev/render.html shots/x.png --w 1280 --h 720 --wait 1500` screenshots a page, prints its console,
  and serves three.js from `node_modules`. Read the PNG to look at it. The GPU here is software (SwiftShader): slow is normal, wrong is not.
* Four cores are shared by several agents. Run one browser at a time, use small sizes while iterating (960x540), and don't loop forever.
* Put scratch files under `shots/`, never in the project.
* `dev/mock.js` gives a living fake `state` (ships, strokes, weather, creature) until the real sim lands.
* No git here. Do not publish anything, do not touch the network beyond npm and Google Fonts, do not spawn further agents.
