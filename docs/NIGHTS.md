# The twelve nights: what each one is for

Every night teaches or twists one thing, has a chart you could recognise from its silhouette, and has one moment people will tell someone about.
Text lives in `js/content/story.js` (read `NIGHT_TEXT` for each night before drawing its chart: the log says what the sea is doing, and the sea must agree).
Titles, dates and teaching lines come from the story file; nights.js only needs `id`, `title`, `date`, `look`, `weather`, chart, arrivals, `allow`, `script`.

## Rules for every chart
* Keep 24 units around the lighthouse free of anything but its own rock. Keep haven mouths open: 20 clear units in front of each.
* Channels: at least 14 units wide where only small craft go, 20 where steamers and brigs go, 26 for the liner. A cautious expert always has two sensible routes.
* 8 to 16 hazards. Group them into a few named features with gaps between, not an even sprinkle. Big empty water matters: it is where glow looks best.
* The west coast (Port Caul) and east coast (Stell) are land, off the sides at |x| about 85 to 115, with real headlands and bays. The shape of the coast stays roughly the
  same all twelve nights (it is one place). The reef changes every night, because something keeps moving it; if you lay the twelve charts over each other the reef should seem
  to turn slowly clockwise about the point (0, 95), and pause at the north side.
* Stacks do not move. Pick four and keep them all twelve nights, give or take a unit: **the Tooth**, **the Deacon**, **Long Meg**, **the Bairn**. Players learn them.
* Ships enter beyond the lamp's first reach (distance from the rock at least 150, or at the east or west edge north of y = 110) and must need help: the straight line from
  entry to haven should cross a hazard for at least two ships in three. A bot that does nothing should fail every night.
* Pacing inside a night: first ship within 5 seconds, a calm opening, two or three rising waves with room to breathe between, a peak at about two thirds, a last easy ship before dawn.

## People who come back
Give these names to arrivals so that players get attached. A regular lost on one night is replaced by a stranger afterwards (code handles it).
* **Bonnie Jean**, smack, Port Caul: nights 1 (the very first ship), 2, 4, 6, 7, 9, 11.
* **Annie Laurie**, mail cutter, Port Caul, `mail: true`: nights 2, 4, 5, 7, 9, 10. She brings the letters. She is fast, fragile, and should arrive at an awkward moment.
* **Clyde Maid**, passenger steamer, Stell: 3, 6, 7, 10.
* **Patience**, coal barge, Stell: 2, 5, 8. Slow. Everybody is always waiting for the Patience.
* **Lady Augusta**, liner, Stell: 7 only, just before midnight, lit from end to end.

## Night by night
1. **Put ashore.** Clear, moon, a few flakes. Port Caul only. Two stacks, one reef, wide water. Six small craft, one at a time and then two together. The Bonnie Jean's straight
   course runs onto the Tooth in about 20 seconds: time enough to read one line and try. Allow 3. About 150 s. Even a clumsy first go should pass.
2. **The chart is wrong.** Both havens; paths cross for the first time. Reefs awash that you cannot see until the dim beam finds them. Allow 3. About 180 s.
3. **Fog.** Banks drift across the lanes. The first steamer, with her wide turns. The horn: build one crossing where two ships will meet unless one is stopped. About 190 s.
4. **Rain on the glass.** The stacks matter: tall ones throw lamp shadows across the obvious lanes, so routes must bend around dark water. First outbound ships (`to: 'sea'`), leaving
   the havens while others come in. About 200 s.
5. **False lights.** Wreckers on the headland south of Stell pull ships off course; scare them and they move. First lugger with no lamp. About 205 s.
6. **The glass is falling.** Storm: big sea, gusts, lightning, rain. Fewer ships, heavier ones, all late. At about two thirds the thing passes under them (`creature`, do: 'pass').
   Lifeboats likely. Allow 3. About 210 s.
7. **The last night of the century.** Aurora, flat calm, hard frost. Few rocks, twenty ships: the danger is each other. Midnight at about 72% of the night (`script: midnight`);
   every ship still out joins in; then ten seconds with nothing arriving at all; then `creature` do: 'answer'. A joyful night with a cold finish. Allow 3. About 230 s.
8. **Ice.** Floes drift down across the lanes with the wind. The creature is in the water from about 25 s and comes to the glow. Learn to draw decoys. About 210 s.
9. **The race.** A great whirl in the middle of the sea with a current around it, reefs in an arc: everything must go the long way round, and the creature circles the rim. About 220 s.
10. **Thick.** Fog so dense that ships are only lanterns, and only when close. Few ships, quiet, slow, frightening, then the horn calls the creature in and it lies by the rock. About 220 s.
11. **Eleven years.** Wind, dark, the hardest traffic of the game, wreckers again; and at about 60% the Annet Grey (`kind: 'ghost'`, to: 'caul') comes down from the north. About 240 s.
12. **Twelfth Night.** No ships. Dead calm, no moon, then the longest dawn. The finale: `finale: { start, gates, exit }`. Three lines of rock between the lighthouse and the gap in the
    north, each with one way through, each needing a wider and gentler turn than the last. The chart should look like a lock and the player's stroke like a key.

`TITLE_NIGHT`: a quiet handsome sea for the title screen: a few ships of different kinds always passing near the tower, driven by a bot; loops without anyone being wrecked.

## Endless (`js/content/endless.js`)
`makeEndless({ seed, daily, day })` returns a night with `endless: true`, `allow: 2`, a chart generated from the seed (use the same coast, the four stacks, and a seeded reef that passes the
same channel checks), changing weather, and several hundred arrivals whose pace rises steadily: an ordinary player should last 4 to 6 minutes, an expert 10 to 12. Mix in every
mechanic as time goes on: fog at some point, wreckers, ice or a whirl, the creature. `daily` uses the day as its seed so everyone gets the same sea.
