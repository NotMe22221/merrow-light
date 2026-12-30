// Every number that changes how the game plays. The logic in this folder reads them and never carries its own.
// Units are world units, seconds and radians unless a comment says otherwise.

export const TUNE = {
  night: {
    dusk: 8,            // length of dusk, at the start
    dawn: 14,           // length of dawn, the last part of the night's duration
    rush: 3,            // when every ship is accounted for, the empty hours run out to dawn over this long
    mourn: 7.5,         // from the loss that fails a night to the end of it, so that it is seen (a sinking takes 7)
    crowd: 16,          // a ship waits outside the chart while another is this close to where she comes in
    crowdWait: 14,      // but no longer than this
    fadeIn: 1.2,        // a ship takes this long to come out of the dark at the edge of the chart
    fadeOut: 2.6,       // and this long to vanish into a harbour
  },

  lamp: {
    reach: 135,         // furthest the pool can be thrown on a clear night
    fogReach: 0.4,      // share of the reach lost in the thickest fog
    rainReach: 0.1,     // share of the reach lost in the heaviest rain
    near: 13,           // nearest the pool can come: the tower stands on a rock
    radius: 6.5,        // radius of the pool of light
    chase: 0.10,        // time constant of the lens swinging after the pointer
    dimSlew: 260,       // fastest the dim pool travels
    burnSlew: 120,      // fastest the burning pool travels
    catch: 3,           // a stroke begins once the pool is this close to the point pressed
    catchTime: 0.3,     // and in any case after this long; the lens hurries to make it
    finish: 0.7,        // after letting go, the longest the shutter stays open to finish the line as drawn
    shutter: 14,        // how quickly the shutter opens and closes, per second
    drain: 0.2,         // pressure used per second of burning
    regen: 0.045,       // pressure won back per second of rest
    pause: 0.4,         // rest before the pressure starts to come back
    recover: 0.22,      // a starved lamp will not burn again below this
    dark: 0.25,         // a stroke breaks after this long behind a rock
    show: 3,            // rocks this far outside the pool are still shown
    showTime: 0.35,     // time for a rock to become fully seen
    seenLife: 7,        // time for a fully seen rock to be forgotten
    litShare: 0.9,      // share of the pool's radius that counts as light on a ship
    sweepArc: 1.2,      // left alone, the lamp sweeps this far either side of north
    sweepRate: 0.2,     // how fast the sweep runs, radians of its own cycle per second
    sweepSlew: 55,      // fastest the pool travels while sweeping
  },

  glow: {
    life: 14,           // seconds a painted point goes on shining
    step: 1.5,          // distance between painted points
    bankLife: 0.6,      // share of that life for glow painted inside a fog bank
    hail: 10,           // a press this close to a ship takes hold of her
    hailBeast: 12,      // and this close to the creature's head takes hold of it
    bowRoom: 3,         // the stroke leaves the bow once the light is this far clear of the hull,
    ahead: 1.1,         // and no further off her course than this, or this much further from her than a hail reaches
    grip: 3,            // points laid before she lets go of what she was doing and follows
  },

  helm: {
    eager: 1.3,         // rad/s of turn asked for per radian off course
    lag: 0.22,          // time for a hull to answer the helm, before her length is counted
    lagPerLen: 0.026,   // extra per unit of length: a liner takes most of a second
    steerage: 0.22,     // share of her turning power left when she has no way on
    slowTurn: 0.55,     // speed kept in the hardest turn, share of cruising speed
    slowFrom: 0.35,     // she starts to slow when this far off her course
    slowFull: 1.35,     // and is at her slowest when this far off
    astern: 2.6,        // a mark further round than this is behind her: she keeps turning whichever way she already is
    stopTime: 1.4,      // time to come to a stop from cruising speed
    heel: 1.2,          // rate of turn that lays a vessel right over
  },

  follow: {
    lookLen: 0.7,       // she steers for a point this many lengths ahead along the glow
    lookTime: 0.9,      // plus this many seconds of travel
    leap: 9,            // she crosses a dark gap in a stroke up to her look-ahead plus this
    endOver: 8,         // the direction of a stroke's end is taken over its last units, so a slip on letting go does not count
    pick: 8,            // a ship following nothing picks up glow this close
    pickOnward: 4,      // but only if it leads at least this much further
    pickSwing: 1.8,     // and does not ask her to turn back on herself
    hold: 5,            // she keeps her heading this long after losing the glow
    turnIn: 12,         // following past her own harbour, she turns in when the mouth is this much beyond its radius
  },

  crew: {
    error: 0.12,        // worst error in a captain's dead reckoning
    errorFade: 34,      // the error closes to nothing over this distance from the harbour mouth
    noticed: 0.25,      // a rock seen this well is steered around
    wary: 0.85,         // share of cruising speed she keeps while feeling her own way in the dark
    range: 22,          // how far ahead of the bow a crew acts on a rock
    rangeTurn: 0.6,     // plus this share of her turning circle: big ships start sooner
    tall: 14,           // tall rocks can be made out unaided this close, with luck set by night.sight
    floe: 13,           // ice is white: whoever is finding her own way sees a floe this close
    clear: 2.4,         // room left between her side and a rock she is steering around
    keep: 0.5,          // reluctance to change which side she is passing a rock, radians
    look: 0.1,          // time between looks around
    lights: 14,         // she can see harbour lights this far beyond the mouth's radius, and goes straight in
    gap: 3.2,           // room kept from a ship ahead on the same course
    gapTime: 0.55,      // plus this many seconds of travel
    pardon: 5,          // after a collision one ship waits until the other is this much further off than that
    sees: 80,           // beyond the light, ships look out this far for each other
    watch: 15,          // and this many seconds ahead
    berth: 5,           // and leave each other this much water
    trust: 16,          // but from this far inside the edge of the light it is the keeper's business
    queue: 42,          // ships bound for one mouth take turns once they are this close to it
    creep: 0.25,        // slowest a ship goes while waiting her turn, share of cruising speed
  },

  danger: {
    from: 5,            // danger begins this long before the blow
    full: 1,            // and is complete this long before it
    rise: 8,            // how quickly the warning comes up, per second
    fall: 2.2,          // and dies away
    linger: 0.4,        // a warning outlasts its cause by this, so that a near miss never flickers
    shoal: 0.6,         // running aground is not the end of the world: the most danger it shows
    step: 0.25,         // the forecast looks ahead in steps of this
    room: 0.15,         // and calls it a blow when this close
    call: 0.2,          // the warning is announced when it passes this
  },

  trouble: {
    struck: 3,          // she lies stopped this long after a strike
    grace: 6,           // and cannot be holed by rock again for this long
    graze: 0.7,         // slower than this into the rock and she only rubs along it
    knock: 3.0,         // speed she is thrown back at
    knockFade: 0.9,     // how quickly that dies, per second
    swing: 0.4,         // how fast her head falls away from the rock, rad/s
    bump: 2,            // two ships lie stopped this long after a collision
    wary: 16,           // and keep out of each other's way, and cannot hurt each other again, for this long
    kiss: 1.2,          // closing slower than this does no harm
    nudge: 2.2,         // speed two ships are pushed apart at
    aground: 9,         // time spent on a shoal
    refloat: 2.0,       // speed she backs off it
    refloatTime: 5,     // longest she backs for
    shoalSlow: 0.5,     // light boats cross a shoal at this share of their speed
    sinking: 7,         // time to go down
    putOff: 2,          // time from the blow to the boat putting off
    boatSouls: [0.6, 0.85], // share of her people who get into it
  },

  boat: {
    life: 55,           // time before the cold wins
    see: 48,            // rowers make for glow this close
    onward: 1.5,        // and will follow even this short a scrap of it
    lights: 22,         // they row for a harbour, or the landing, this far beyond its radius
    drift: 0.4,         // speed with nothing to row for
    fend: 1.2,          // time lost fending off a rock
    chill: 0.1,         // and warmth lost
  },

  horn: {
    earshot: 150,       // how far off a ship still hears it
    hold: [0, 4.5, 6],  // how long ships stop, by level
    cool: [0, 22, 15],  // time between blasts, by level
    ring: 2.6,          // how long the blast itself lasts
  },

  rocket: {
    burn: 6,            // how long the sea is lit
  },

  weather: {
    sail: 0.25,         // most a wind can add to or take from a sailing ship's speed
    gustTime: 2.5,      // length of a gust
    gustPush: 4.4,      // sideways speed at the height of a full gust
    gustSteam: 0.6,     // share of that felt by a vessel with no sail
    flash: 2.2,         // how quickly lightning dies, per second
    flashSeen: 0.6,     // how well lightning shows the rocks
    bankDrift: 1.6,     // speed of a fog bank in a full wind
    currentEdge: 0.7,   // a current is at full strength inside this share of its radius
    whirlSpin: 4.2,     // speed round a whirl near its middle, at strength 1
    whirlPull: 2.3,     // speed inward near its middle, at strength 1
    whirlHole: 0.34,    // inside this share of the radius it breaks ships
    whirlBite: 4,       // a point of hull this often
    easeOver: 12,       // a scripted change of weather takes this long unless it says otherwise
  },

  ice: {
    drift: 1.1,         // speed of a floe in a full wind, plus
    driftLeast: 0.25,   // this in no wind at all
    spin: 0.05,         // how fast floes turn
    soft: 0.92,         // share of a floe's radius that is hard
    shove: 2.4,         // speed a floe is knocked away at
    breakTime: 2.5,     // a broken floe is gone in this
    melt: 0.3,          // how quickly the burning lamp melts one, per second
    breakers: ['steamer', 'liner'], // who goes through it
  },

  wrecker: {
    lure: 55,           // a ship finding her own way steers for a false light this close
    kindle: 2.2,        // time for a fire to come up
    nerve: 1.4,         // time in the beam before they run
    calm: 3,            // time to get their nerve back
    out: 0.5,           // time for the abandoned fire to die
    away: 25,           // time before they light another
    room: 3,            // the beam counts when it falls this close outside its pool
    apart: 28,          // the next fire is at least this far from the last
  },

  beast: {
    segments: 20,       // links in its body
    link: 3.4,          // distance between them
    girth: 2.6,         // half its width at the shoulders
    speed: 8.5,         // following glow
    roam: 4.4,          // circling
    flee: 11,           // running from the horn
    accel: 1.3,         // slow to gather way
    turn: 0.5,          // slow to turn
    see: 45,            // it finds glow this far off
    onward: 6,          // but only if it leads somewhere
    linger: 2.5,        // it goes on this long after losing the glow
    ring: 24,           // radius it circles at
    startle: 8,         // how long the horn frightens it
    wait: 20,           // how long it waits by the rock when the horn calls it
    berth: 17,          // how far from the lamp it lies while it waits
    room: 6,            // berth it gives to rocks too tall to pass under
    shoulders: 4,       // head and first links that shoulder ships aside
    deep: 0.5,          // deeper than this it passes under everything: it is only a danger when it has come up after a light
    shove: 9,           // speed a ship is thrown aside at
    again: 6,           // the same ship is not thrown again for this long
    frail: 2,           // ships with this much hull or less are holed by it
    callEvery: [16, 28],// time between calls
    callTime: 3,        // length of a call
    passSpeed: 6,       // the first time it is seen: in no hurry
  },

  finale: {
    speed: 2.8,         // led out: slow, because it is very long and trusts you
    turn: 0.27,         // so it needs about ten units to come round
    accel: 0.9,
    rest: 3.8,          // it stops this long at each gate, and sounds
    clear: 2.7,         // closer than this to rock and it scrapes
    sting: 0.34,        // hurt taken by one scrape
    heal: 0.02,         // hurt lost per second
    sound: 1.6,         // time to go down after a scrape
    back: 3.2,          // time it is gone before it comes up at the last gate
    shy: 2,             // scrapes on one leg before it starts to feel for the rock itself
    shyRoom: 1.4,       // berth it then keeps, beyond the least it needs
    still: 9,           // how long the horn holds it
    look: 0.45,         // at rest it turns its head toward the light at up to this rate
    ask: 8,             // left without light, it calls this often
    gather: 26,         // past the last gate, it can feel the open sea this far from the gap
    lastDrain: 0.1,     // the last stretch: the lamp uses this share of its usual pressure, so that nobody runs out in the middle of it
    lead: 0.42,         // and it goes on while the beam burns within this bearing of the gap
    leave: 5.2,         // speed out through the gap
    beyond: 20,         // it swims this far out before it comes round
    curl: 13,           // in a circle of this radius, to look back
    stop: 3.4,          // outside, it stops this long before it sounds
    notes: 3.6,         // the three notes, and then it goes down
    calm: 0.5,          // share of the wind and sea that dies as it goes
    patience: 420,      // the night ends if the lamp has not been opened for this long: there is nobody there
  },

  difficulty: {
    gentle: { speed: 0.85, allow: 2, regen: 1.35, glow: 1.2 },
    steady: { speed: 1, allow: 0, regen: 1, glow: 1 },
    hard: { speed: 1.12, allow: -1, regen: 0.9, glow: 1 },
  },
};

export const NO_LOADOUT = { reach: 1, radius: 1, drain: 1, regen: 1, slew: 1, glowLife: 1, seenLife: 1, hornLevel: 0, hornCool: 1, rockets: 0, boatLife: 1, hull: 0 };
