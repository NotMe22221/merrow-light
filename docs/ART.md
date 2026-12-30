# Art direction

**One picture.** A small round black-green sea at night, a red and white lighthouse standing at the top of its curve, and one long bone-white beam.
Where the beam has burned, the water keeps a pale jade milk-glow that small ships follow home. Christmas week, 1899. Snow on every ledge.

## Mood
Cold, tender, a little uncanny. Quiet more than spooky. Think of a hand-tinted magic-lantern slide that moves: strong silhouettes,
few hues, light doing all the work. Reference feelings: Eric Ravilious lighthouses, Winslow Homer night seas, "milky seas" photographs, Stevenson engineering drawings.

## Colour (linear light in the renderer; these are display values)
| Role | Value |
| --- | --- |
| Deep water | `#04181a` to `#0c302f` bottle green, never blue-navy |
| Water where lit by sky | `#1b4a47` |
| Night sky | zenith `#0a1517`, horizon `#23403f`; dusk horizon `#c98a6b` ember through `#4a4a57`; dawn `#f1c7ad` to `#8fb0ae` |
| Lamp beam | `#fff1d2` bone white. Not amber, not yellow |
| Glow in the sea | `#a9f5d6` body, `#e6fff3` heart: jade milk. Not cyan, not neon. It should look like cold milk poured in black tea |
| Signal red | `#e0432d` lighthouse bands, buoys, pennants, danger. The only hot colour. Rare |
| Snow, foam | `#dfe9e4` |
| Rock | `#1a2322` wet, `#3a4542` dry, warm streaks `#4b4238` |
| Village windows | `#ffcf8f` small and few, until ships come home |
Avoid: navy with amber neon, cyan bioluminescence, purple gradients, lens-flare excess.

## Shape
Faceted, confident, readable at 30 px. Big planes, a few true details (gallery rail, rudder, funnel band, ratlines). Slight exaggeration: tall masts, fat hulls,
steep rocks. Low-poly silhouettes with rich light and a fine noise, not flat plastic. Stacks lean and have strata. The lighthouse has real proportions (a Stevenson tower: flared base, gentle taper).

## Light
The lamp is the key light. Everything it touches turns bone white and throws a hard shadow away from the tower. Moonlight is a weak cool fill from behind-left. Ship lanterns are tiny and warm.
Contrast is high, but the player must always be able to find: every ship, every breaking reef, the haven mouths. If in doubt, rim light.

## Interface
Period lettering, modern restraint. **Besley** (a Clarendon, 1845, the face of printed notices to mariners) for everything printed;
**La Belle Aurore** for what the keeper writes by hand. Titles big and sure, small text never under 13 px.
Paper is *azure laid*, the pale blue-green ledger paper of the period: `#cfdedd` with ink `#16232b`, ruled in faint blue with one red column rule `#c8412c`. Never cream.
Over the sea, interface is bone type on nothing: no boxes, no blur panels. A single thin rule or a brass gauge at most.
Sentence case. No tracked capitals, no emoji, no icon fonts: draw small SVG icons that look like chart symbols.

## Voice
The keeper writes short, plain, dry sentences and notices things. No purple prose, no exclamation marks, no lore dumps. Humour is allowed and is very quiet.
