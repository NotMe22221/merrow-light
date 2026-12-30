# Merrow Light

A lighthouse game for the browser. The light goes where you point it. The ships go where the light has been.

Twelve nights at the end of 1899, told in a keeper's log; an endless night; one sea a day that is the same for everybody; and a chart table
where players draw nights of their own and pass them on.

Everything is made by code: the sea, the ships, the rocks, the weather, the music and every sound. There are no image, model or audio files.

## Run it

```bash
npm install
```

```bash
node tools/serve.mjs
```

Then open the address it prints. The sources take three.js from a CDN through an import map, the tests take it from `node_modules`, and the built
page in `dist/` has it inside: apart from two typefaces, that page asks for nothing from anywhere.

## Play

Move the pointer to aim. Hold to burn: the sea keeps glowing where the beam has been, for about fourteen seconds, and ships follow the glow in the
direction it was drawn. The dim beam costs nothing and shows what is under the water. Later nights add the horn (`H`) and rockets (`R`).
Arrow keys and space do everything the pointer does. Escape pauses.

## Where things are

| | |
| --- | --- |
| `js/core` | constants, maths, the round world, waves, the chart as distances |
| `js/sim` | the rules, with no drawing in them: `createSim({ night, loadout, seed, difficulty })`, and the bots that test them |
| `js/render`, `js/models` | the picture: sea, sky, light, weather; and the shapes, built when the page opens |
| `js/audio` | the instruments, the score, the sea |
| `js/ui`, `css/ui.css` | every page and the watch display |
| `js/table`, `css/table.css` | the chart table |
| `js/content` | the story, the twelve charts, the endless sea |
| `js/game` | what holds it together: the flow from night to day, saves, input, the photograph and the film of each night |
| `docs` | the contract between those parts, the rules, the art direction, what each night is for |

A night is only its seed and what the keeper did, so it can be run again exactly. The photograph and the film of a night are made that way.

## Tools

| | |
| --- | --- |
| `node --test tests/*.test.mjs` | the tests |
| `node tools/bots.mjs --nights all --skills 0,0.5,0.8,1 --seeds 6` | how hard is every night |
| `node tools/campaign.mjs` | the whole story in a real browser, by keyboard, with a picture of every page |
| `node tools/monkey.mjs --seed 3 --mobile` | a careless player |
| `node tools/film.mjs --night 5 --from 20 --to 32 --out film.mp4` | a clip of the game with a bot at the lamp |
| `node tools/sound.mjs --night 5 --from 20 --to 32 --out film.wav` | the sound of the same clip, to the frame |
| `node tools/trailer.mjs --out trailer.mp4` | the trailer: the shots are in `tools/shots.mjs` |
| `node tools/hand.mjs open --port 9100` | play by hand on a machine that cannot draw the game at speed |
| `node tools/check.mjs` | files that are missing or used nowhere |
| `node tools/build.mjs` | the page as it is published, in `dist/` |
