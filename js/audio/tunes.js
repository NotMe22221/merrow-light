// The written music, as data. Nothing in here makes a sound.
//
// THE CALL is three notes: D, up a fifth to A, back down a fourth to E. It is the horn, it is the bass under the first verse of the
// first night, it opens the title tune, and it is what answers from under the rock.
// It has no third, so for twelve nights nobody can say whether it is a sad call or not. The missing note is F sharp, a step above
// the last one, and it is the note that would tell you. The whole score is written round the hole: F sharp is never played until
// the creature is out through the north gap. Anyone adding a tune should keep to that, or the ending has nothing to give.
//
// Tunes are in 3/4 and lean on the second beat, like a sarabande: D4:1 A4:2 is D for one beat, A for two. r is a rest, | a bar line.
// Chords are bass first, then the hands: "D2 A3 D4 F4 *2" is held for two bars.

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (s) => {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(s);
  return STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1);
};
// -> [{ beat, beats, midi }] with .beats = the length of the whole tune
export const tune = (text) => {
  const notes = [];
  let beat = 0;
  for (const w of text.replace(/\|/g, ' ').trim().split(/\s+/)) {
    const [name, len] = w.split(':'), beats = Number(len);
    if (name !== 'r') notes.push({ beat, beats, midi: midi(name) });
    beat += beats;
  }
  notes.beats = beat;
  return notes;
};
// -> [{ bass, hands: [midi], bars }]
export const chords = (text) => text.split('|').map((c) => {
  const w = c.trim().split(/\s+/), bars = /^\*\d+$/.test(w[w.length - 1]) ? Number(w.pop().slice(1)) : 1;
  const [bass, ...hands] = w.map(midi);
  return { bass, hands, bars };
});

export const CALL = [midi('D4'), midi('A4'), midi('E4')];
export const LAST_NOTE = midi('F#4');

const verse = (harmony, ...tunes) => ({ chords: chords(harmony), tunes: tunes.map(tune) });

// The Merrow tune. Four lines; the first, second and last begin with the call, and it always stops on the E.
export const THEME_1 = verse(
  'D2 A3 D4 F4 | C2 G3 C4 E4 | B1 G3 B3 D4 | A1 A3 C4 E4 | D2 A3 D4 F4 | F2 A3 C4 F4 | G2 G3 B3 D4 | A1 A3 C4 E4',
  'D4:1 A4:2 | E4:2 F4:1 | G4:2 F4:1 | E4:3 | D4:1 A4:2 | C5:2 B4:1 | A4:2 G4:1 | A4:3',
);
export const THEME_2 = verse(
  'G2 G3 B3 D4 | F2 A3 C4 F4 | E2 G3 B3 E4 | A1 A3 C4 E4 | D2 A3 D4 F4 | C2 G3 C4 E4 | B1 G3 B3 D4 | D2 A3 D4 E4',
  'A4:1 D5:2 | C5:2 A4:1 | B4:2 G4:1 | E4:3 | D4:1 A4:2 | E4:2 F4:1 | G4:2 F4:1 | E4:3',
);

// Each night's look has its own mode, pace, hands and verses.
// glow: the notes the painted sea may ring. up: how many semitones those are raised. air: bars of near silence between verses.
// flat: the B is B flat.
export const LOOKS = {
  clear: { // Dorian, plain, a folk song somebody nearly remembers
    tempo: 58, air: 3, glow: 'D E G A B', up: 0, pad: 'harmonium', leads: ['piano', 'reed', 'piano'],
    verses: [
      verse('D2 A3 D4 F4 *2 | A1 A3 C4 E4 *2 | E2 G3 B3 E4 *2 | G2 G3 B3 D4 *2', // the call is in the bass
        'A4:3 | F4:2 G4:1 | E4:3 | C4:1 D4:2 | E4:1 G4:2 | B4:3 | A4:2 G4:1 | D4:3',
        'D5:3 | C5:1 A4:2 | C5:2 B4:1 | A4:1 E4:2 | G4:2 A4:1 | B4:1 G4:2 | D4:1 B4:2 | A4:3'),
      verse('D2 A3 D4 F4 *2 | F2 A3 C4 F4 *2 | C2 G3 C4 E4 *2 | G2 G3 B3 D4 *2',
        'D4:1 A4:2 | A4:1 G4:1 F4:1 | A4:2 C5:1 | C5:1 A4:2 | G4:2 E4:1 | E4:1 G4:1 C5:1 | B4:2 G4:1 | D4:3',
        'F4:1 E4:1 D4:1 | A4:3 | C5:1 D5:2 | C5:1 A4:2 | G4:1 C5:2 | B4:1 A4:1 G4:1 | B4:1 D5:2 | D5:3'),
    ],
  },
  overcast: { // the B is flat: Aeolian, lower and closer
    tempo: 54, air: 3, flat: true, glow: 'D F G A C', up: 0, pad: 'strings', leads: ['piano', 'bow', 'reed'],
    verses: [
      verse('D2 A3 D4 F4 *2 | Bb1 F3 Bb3 D4 *2 | G1 G3 Bb3 D4 *2 | A1 A3 C4 E4 *2',
        'D4:1 F4:2 | E4:1 D4:2 | F4:3 | D4:1 F4:1 G4:1 | G4:2 Bb4:1 | A4:1 G4:2 | E4:3 | C4:1 E4:2',
        'A4:2 Bb4:1 | A4:1 F4:2 | D4:1 F4:2 | Bb4:3 | D5:1 Bb4:2 | A4:1 G4:2 | A4:1 C5:2 | E4:3'),
      verse('F2 A3 C4 F4 *2 | G2 Bb3 D4 G4 *2 | A2 A3 D4 F4 *2 | A1 G3 C4 E4 *2',
        'A4:3 | F4:1 G4:1 A4:1 | Bb4:2 A4:1 | G4:3 | F4:2 E4:1 | D4:1 F4:2 | E4:3 | r:3'),
    ],
  },
  fog: { // chords that move without the bass moving; no pulse to hold on to
    tempo: 48, air: 4, glow: 'D E A B', up: 0, pad: 'glass', leads: ['glass', 'reed', 'piano'],
    verses: [
      verse('D2 A3 D4 E4 *2 | D2 G3 C4 D4 *2 | D2 A3 B3 E4 *2 | D2 A3 C4 E4 *2',
        'r:3 | E4:3 | r:1 G4:2 | D4:3 | r:3 | B4:1 A4:2 | E4:3 | r:3',
        'r:3 | D4:1 A4:2 | E4:3 | r:3 | r:3 | r:3 | r:1 C5:2 | A4:3'),
      verse('A1 A3 B3 E4 *2 | G1 G3 B3 D4 *2 | D2 A3 D4 E4 *2 | D2 A3 C4 E4 *2',
        'r:3 | B4:1 A4:2 | G4:3 | D4:1 G4:2 | E4:3 | r:3 | r:3 | C5:1 A4:2'),
    ],
  },
  rain: { // an E runs through every chord like a drip into a bucket
    tempo: 66, air: 3, glow: 'C D E G A', up: 0, pad: 'harmonium', leads: ['piano', 'box', 'piano'], patter: true,
    verses: [
      verse('D2 F3 C4 E4 *2 | A1 G3 C4 E4 *2 | F2 A3 C4 E4 *2 | C2 G3 D4 E4 *2',
        'E4:1 E4:1 A4:1 | G4:2 E4:1 | E4:1 E4:1 C5:1 | B4:2 A4:1 | A4:1 G4:1 E4:1 | C4:3 | D4:1 E4:2 | G4:3'),
      verse('G2 G3 B3 D4 *2 | D2 F3 A3 D4 *2 | A1 A3 C4 E4 *2 | E2 G3 B3 E4 *2',
        'D5:1 B4:2 | G4:1 A4:1 B4:1 | A4:1 F4:2 | D4:3 | C4:1 E4:2 | A4:1 B4:1 C5:1 | B4:3 | r:1 G4:2'),
    ],
  },
  storm: { // in six; the call turns over and over in the bass, on every root
    tempo: 162, air: 2, flat: true, glow: 'D F G A C', up: 0, pad: 'strings', leads: ['bow'],
    verses: [
      verse('D2 A3 D4 F4 *2 | Bb1 F3 Bb3 D4 *2 | G1 G3 Bb3 D4 *2 | A1 A3 D4 E4 *2',
        'A3:6 | F3:6 | G3:3 A3:3 | Bb3:6 | A3:3 G3:3 | D3:6 | E3:6 | r:6'),
      verse('D2 A3 D4 F4 *2 | C2 G3 C4 Eb4 *2 | Bb1 G3 Bb3 Eb4 *2 | A1 G3 Bb3 E4 *2',
        'D4:6 | A3:6 | C4:3 Bb3:3 | G3:6 | Eb4:6 | D4:3 Bb3:3 | A3:6 | r:6'),
    ],
  },
  aurora: { // the last night of the century: F Lydian, everything lifted a little off the ground
    tempo: 56, air: 3, glow: 'C E G A B', up: 0, pad: 'glass', leads: ['box', 'glass', 'piano'],
    verses: [
      verse('F2 A3 C4 E4 *2 | F2 B3 D4 G4 *2 | E2 G3 B3 D4 *2 | A1 A3 C4 E4 *2',
        'C5:1 E5:2 | D5:1 C5:2 | B4:3 | G4:1 B4:2 | D5:2 B4:1 | G4:3 | A4:1 C5:2 | E5:3'),
      verse('C2 G3 C4 E4 *2 | D2 A3 D4 F4 *2 | F2 A3 C4 E4 *2 | G2 G3 B3 D4 *2',
        'G4:1 E5:2 | D5:1 C5:1 G4:1 | A4:1 D5:2 | F5:3 | E5:2 C5:1 | A4:1 C5:2 | B4:1 D5:2 | G4:3'),
    ],
  },
  ice: { // bare fifths and a music box, very high and very slow
    tempo: 50, air: 4, glow: 'D E A B', up: 12, pad: 'glass', leads: ['box', 'piano', 'glass'],
    verses: [
      verse('D2 A3 E4 A4 *2 | C2 G3 D4 G4 *2 | G1 G3 D4 A4 *2 | A1 A3 E4 B4 *2',
        'A4:1 E4:2 | r:3 | G4:1 D4:2 | r:3 | A4:1 B4:2 | A4:1 G4:2 | E4:3 | r:3'),
      verse('E2 B3 D4 A4 *2 | D2 A3 D4 G4 *2 | A1 A3 D4 E4 *2 | D2 A3 D4 E4 *2',
        'D5:3 | B4:1 A4:2 | G4:3 | r:3 | E4:1 A4:2 | D4:3 | E4:3 | r:3'),
    ],
  },
  dead: { // eleven years ago tonight: the concertina that went down with her
    tempo: 52, air: 4, glow: 'E F A B C', up: 0, pad: 'harmonium', leads: ['squeeze', 'bow', 'squeeze'],
    verses: [
      verse('A1 A3 C4 E4 *2 | E2 G3 B3 E4 *2 | F2 A3 C4 F4 *2 | D2 A3 D4 F4 | D2 A3 D4 E4',
        'E4:1 A4:2 | B4:1 C5:2 | B4:3 | G4:1 E4:2 | A4:1 C5:2 | A4:1 G4:1 F4:1 | D4:1 F4:2 | E4:3'),
      verse('D2 A3 D4 F4 *2 | A1 A3 C4 E4 *2 | B1 G3 B3 D4 *2 | C2 G3 C4 E4 *2',
        'A4:1 D5:2 | C5:1 A4:2 | C5:1 B4:1 A4:1 | E4:3 | D4:1 G4:2 | B4:1 A4:1 G4:1 | E4:1 G4:2 | E4:3'),
    ],
  },
  last: { // Twelfth Night: only the tune itself, built up a voice at a time as the gates are passed
    tempo: 54, air: 2, glow: 'D E G A B', up: 0, pad: 'harmonium', leads: ['reed', 'bow', 'piano'], verses: [THEME_1, THEME_2],
  },
};
export const lookOf = (name) => LOOKS[name] || LOOKS.clear;

// Lamp-lighting: the bass goes down a step at a time with the sun.
export const DUSK = verse('D2 A3 D4 F4 *2 | C2 G3 C4 E4 *2 | Bb1 F3 Bb3 D4 *2 | A1 A3 C4 E4 *2',
  'A4:3 | D4:1 F4:2 | G4:3 | E4:1 C4:2 | F4:3 | D4:2 Bb3:1 | E4:3 | r:3',
  'r:3 | F4:1 E4:1 D4:1 | E4:3 | r:1 G4:2 | F4:1 D4:2 | r:3 | C4:1 E4:2 | r:3');
// Three rising chords for the end of a watch, in the wrong key to be home, but warm.
export const DAWN = chords('F2 A3 C4 F4 | G2 B3 D4 G4 | C2 C4 E4 G4 *2');
export const DAWN_AFTER = verse('C2 G3 C4 E4 | G2 G3 B3 D4 | A1 A3 C4 E4 | F2 A3 C4 F4 | C2 G3 C4 E4 | F2 A3 C4 F4 | G2 G3 B3 D4 | C2 G3 C4 E4',
  'E4:1 G4:2 | D4:3 | C4:1 E4:2 | A4:3 | G4:1 C5:2 | A4:1 F4:2 | G4:1 D4:2 | E4:3');
// Mending things by daylight.
export const DAY_1 = verse('F2 A3 C4 F4 | E2 G3 C4 E4 | D2 A3 D4 F4 | Bb1 F3 Bb3 D4 | F2 A3 C4 F4 | G1 G3 Bb3 D4 | C2 G3 C4 E4 | F2 A3 C4 F4',
  'C5:1 A4:2 | G4:1 E4:2 | F4:1 G4:1 A4:1 | D5:3 | C5:1 A4:1 F4:1 | G4:1 Bb4:2 | A4:1 G4:2 | F4:3');
export const DAY_2 = verse('Bb1 F3 Bb3 D4 | F2 A3 C4 F4 | G1 G3 Bb3 D4 | D2 A3 D4 F4 | Bb1 F3 Bb3 D4 | F2 A3 C4 F4 | C2 G3 Bb3 E4 | F2 A3 C4 F4',
  'D5:2 C5:1 | A4:3 | Bb4:2 A4:1 | F4:3 | D4:1 F4:2 | A4:1 C5:2 | Bb4:1 G4:1 E4:1 | F4:3');

// "Eternal Father, strong to save" (Dykes, 1861): the hymn book in the parlour lies open at it. Played when somebody did not come in. In 4.
export const PERIL = {
  chords: [{ beat: 0, beats: 1, midis: ['F2', 'C4'] }, { beat: 1, beats: 4, midis: ['F2', 'C4', 'F4'] }, { beat: 5, beats: 2, midis: ['Bb1', 'D4', 'F4'] }, { beat: 7, beats: 3, midis: ['F2', 'C4', 'F4'] }]
    .map((c) => ({ ...c, midis: c.midis.map(midi) })),
  tune: tune('F4:1 A4:1.5 A4:0.5 C5:1 C5:1 D5:1 D5:1 C5:3'),
};
// Auld Lang Syne (traditional), one verse. In 4, starting on the upbeat.
export const SYNE = {
  tune: tune('C4:1 F4:1.5 F4:0.5 F4:1 A4:1 G4:1.5 F4:0.5 G4:1 A4:1 F4:1.5 F4:0.5 A4:1 C5:1 D5:3 D5:1 C5:1.5 A4:0.5 A4:1 F4:1 G4:1.5 F4:0.5 G4:1 A4:1 F4:1.5 D4:0.5 D4:1 C4:1 F4:3'),
  drone: tune('r:1 F3:4 C3:4 F3:4 Bb2:4 F3:4 C3:4 Bb2:2 C3:2 F3:3'),
};

// The ending. The same tune, the same bass, and the note that was missing.
export const HOME_1 = verse(
  'D2 A3 D4 F#4 | C#2 A3 C#4 E4 | B1 G3 B3 D4 | A1 A3 C#4 E4 | B1 F#3 A3 D4 | F#2 A3 C#4 F#4 | G2 G3 B3 D4 | F#2 A3 D4 F#4',
  'D4:1 A4:2 | E4:2 F#4:1 | G4:2 F#4:1 | E4:3 | D4:1 A4:2 | C#5:2 B4:1 | A4:2 G4:1 | A4:3',
);
export const HOME_2 = verse(
  'B1 F#3 B3 D4 | A1 A3 C#4 F#4 | G2 G3 B3 D4 | E2 G3 B3 E4 | D2 A3 D4 F#4 | C#2 A3 C#4 E4 | B1 G3 B3 D4 | A1 G3 D4 E4',
  'A4:1 D5:2 | C#5:2 A4:1 | B4:2 G4:1 | E4:3 | D4:1 A4:2 | E4:2 F#4:1 | G4:2 F#4:1 | E4:3',
);
// The call, all the way through and in the right order; then the tune at last puts its foot on the ground.
export const HOME_CLOSE = verse(
  'D2 A3 D4 F#4 | A1 G3 D4 E4 *2 | D2 A3 D4 F#4 *2 | E2 G3 B3 E4 | A1 G3 C#4 E4 | D2 F#3 A3 D4 *3',
  'D4:1 A4:2 | E4:3 | r:3 | F#4:3 | r:3 | G4:1 F#4:2 | E4:3 | D4:3 | r:3 | r:3',
);
