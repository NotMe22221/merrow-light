# Rules of the sea

The numbers are starting points. They live in `js/sim/tune.js` so balance work never touches logic.

## 1. The lamp
* The keeper aims with the pointer. The pool of light chases the aim with a little weight: critically damped, about 0.10 s,
  capped at 260 units/s while dim and 120 units/s while burning. It should feel like a heavy lens on good bearings, not lag.
* Reach starts at 135 units, clamped along the bearing. Fog shortens it (x (1 - 0.4 fog)).
* **Dim** (not holding): free. A thin beam. It *shows*: hazards within the pool radius + 3 gain `seen` quickly (full in 0.35 s),
  and lose it over 7 s once the light leaves. Lit ships get `lit`.
* **Burning** (holding): costs pressure, 0.105/s. The pool paints glow. Pressure returns at 0.07/s while dim, after a 0.4 s pause.
  At zero the lamp starves: shutter closes, no burning until pressure is back to 0.22.
* **Rock faces**: if the ray lands in a lamp shadow (`field.beamHit`), the pool sits on the rock and nothing is painted.
* **Idle** (no pointer for 3 s, or it left the window): the lamp sweeps slowly by itself across the northern arc, dim, showing rocks.

## 2. Glow
* Pressing begins a stroke once the pool has caught up with the point pressed (within 3 units, or 0.3 s at most).
* If the press is within 10 units of a ship, she is **hailed**: the stroke starts at her bow and she follows it and nothing else.
  If two ships are close, take the nearer; a ship already following loses her old stroke for the new one.
* Points are laid every 1.5 units and live `glowLife` = 14 s. Holding the light still keeps the last point fresh.
* A stroke stops when the shutter closes, the lamp starves, or the pool goes behind a rock for more than 0.25 s.

## 3. How ships follow
* A ship following a stroke steers for the point a short way ahead of her along it (look-ahead = 0.7 x length + 0.9 s of travel),
  always in the direction it was painted. She slows for hard turns (down to 55%). Turn rate scales with speed: a stopped ship cannot turn fast.
* If the glow ahead of her has faded, or she reaches the end of a finished stroke, she **holds** her heading for 5 s, then goes back to **approach**.
* A ship not following anything who comes within 8 units of live glow picks it up at the nearest point and follows it onward,
  whoever it was meant for. This is a feature: one good road can serve three ships. It is also how things go wrong.
* **Approach**: the captain's dead reckoning. She heads straight for her haven with a small personal error (up to 0.12 rad, seeded),
  straight through anything in between.
* **What crews can see**: in approach or hold, a ship steers around a hazard only if it is `seen` > 0.25 (or, with chance set by
  `night.sight`, a tall hazard within 14 units) and within 22 units ahead. So pointing the dim beam at a rock in front of a ship saves her for free.
  A ship following glow trusts it completely and will follow it onto the rocks.

## 4. Trouble
* **Strike** (solid hazard within beam/2 of her capsule): one point of hull, she stops dead, is pushed clear along the shoreline normal,
  and drifts `struck` for 3 s. Hull 0: she sinks. Smacks and cutters have hull 1.
* **Collision** between two ships: a point of hull each, both stop and are nudged apart, 2 s before they can hit each other again.
  Ships below 1.2 units/s do no damage (kissing at the harbour mouth is fine).
* **Shoal**: draught >= 1 runs `aground` for 9 s, then floats off the way she came. No damage. Smacks slow to half speed over it.
* **Sinking** takes 7 s, then the wreck is gone from the map (the bones stay as a `wreck` hazard only if the night says so).
  At 2 s a **lifeboat** puts out with 60 to 85% of her souls. The boat rows slowly to the nearest glow, or drifts. It has 55 s before the cold wins.
  Bring it to any haven or to the landing on Merrow Rock.
* **danger** is time to impact on the present course: 0 beyond 5 s, 1 at 1 s. Only for hazards and other ships she will actually hit.

## 5. Coming home
* Within `r` of her haven's mouth she is home. A village window lights for every ship.
* The wrong haven still saves everyone: outcome `diverted`. Outbound ships (`to: 'sea'`) are home when they pass the sea gate in the north.
* At dawn, every ship still afloat can see for herself: outcome `late`, all souls saved, but she does not count as brought home.
* The night fails when more than `allow` ships are lost. Lifeboat souls soften the tally of souls, not of ships.
* Three lamps per night: reached dawn; no ship lost; every ship home to her own port.

## 6. The keeper's other tools
* **Horn** (from night 3): every ship within earshot stops for 4.5 s and holds her heading. Cooldown 22 s. Level 2 (repaired twice): 6 s and 15 s.
  It frightens the creature, until it doesn't.
* **Rockets** (from night 4): the whole sea is lit for 6 s. Every hazard is `seen`, every ship visible.

## 7. Weather
* Wind pushes sailing ships: speed x (1 + 0.25 sail cos(angle to wind) windSpeed). Gusts shove everyone sideways for 2.5 s.
* Fog banks: painting inside one makes glow that lives 60% as long. Rain shortens reach by 10%. Lightning marks every hazard `seen` 0.6 for a moment.
* Currents carry anything inside their circle. Whirls pull inward and around; a ship within a third of the radius loses hull every 4 s.
* Ice floes drift with the wind. They hole small ships; steamers and liners break them.

## 8. Wreckers (night 5)
Figures with a fire on a headland. A ship in approach or hold within 55 units steers for it instead of her haven. Keep the beam (dim is enough)
on them for 1.4 s and they run; the fire dies and is lit again somewhere else 25 s later.

## 9. The Merrow
Enormous (a chain of 20 segments, 3.4 apart), slow to turn, never hostile. It follows glow like a ship, only sooner, from further (45 units) and faster (8.5).
* It cannot be hurt by ships. Whatever its head and first segments pass under is shouldered aside: a hard shove, and a point of hull for anything with hull 1 or 2.
* Left alone it circles in the deep water. A decoy stroke draws it off. The horn startles it: it dives and runs from the rock for 8 s.
* Night 6: one pass under the storm, seen by lightning (`script: creature pass`), harmless. Night 7: after the midnight horns, something answers.
* Nights 8 to 11: it is in the water. From night 10 the horn calls it instead: it turns toward the rock and waits.
* **Night 12**: no ships to save. Lead it out: it starts among the reefs near the rock and must pass three gates and the gap in the north.
  Its body follows its head's path exactly, so cutting a corner scrapes it along the rock: `hurt` rises, it sounds and goes back to the last gate.
  The horn holds it still while you wait for the way to be clear. When the tail clears the last gate: `creature:free`.

## 10. The ghost (night 11)
The *Annet Grey*, a brig eleven years overdue. She is visible only when the beam is **not** on her. She follows glow like any ship.
If she strikes, she is not lost: she fades and starts again from the north (`ghost:again`). Bringing her home does not count toward the tally. It matters anyway.

## 11. Loadout (what daylight work changes)
`{ reach, radius, drain, regen, slew, glowLife, seenLife, hornLevel, hornCool, rockets, boatLife, hull }`: multipliers default 1,
except `hornLevel` 0 to 2, `rockets` count, `hull` +0 or +1 for smacks and cutters.

## 12. Difficulty
`gentle`: ships 15% slower, allow +2, regen x1.35, glowLife x1.2, and the sea runs at 60% speed while the shutter is open.
`steady`: as written. `hard`: ships 12% faster, allow -1 (minimum 0), regen x0.9.
