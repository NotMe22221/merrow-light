// The keeper's log, the letters, the places on the rock, and the ending.
// Voice: short, plain, dry. The keeper notices things and does not explain them.
//
// Facts, for whoever edits this next:
//   4 January 1889  Principal Keeper Abel Crane is frightened by the thing that has followed the beam in through the
//                   north gap, and puts the lamp out for nine minutes. In those nine minutes the creature loses the gap and is
//                   shut inside the reef, and the brig Annet Grey (nine aboard, Davy Muir mate) loses the light and is wrecked.
//                   Crane logs "fault in lamp". The reef has not matched its chart since: the creature keeps shifting it.
//   14 December 1899 Crane, Rae and young Innes take the boat and the hand lamp to lead it out. They do not come back.
//   25 December     The narrator, Davy's brother or sister (never say which), is put ashore as relief.
//   Nan Muir is Davy's widow, in Port Caul. Isa is ten, born the spring after. She has never known the sea without it.

export const NIGHT_TEXT = {
  1: {
    title: 'Put ashore',
    dusk: [
      'Put ashore on Merrow Rock at noon. The light has been out for eleven nights and nobody can say why. The boat did not wait to find out. It will be back the day after Twelfth Night with a new crew, and until then I am the crew.',
      'Nobody came down to the landing. The door was on the latch. Three beds, made. Three mugs, washed, upside down on a cloth.',
      'I called their names in every room, which does not take long. Crane. Rae. Innes.',
      'The last entry in the log is 14 December. Wind west, light. Lamp sound. All well.',
      'It is four o’clock and getting dark, and there are boats out there. The lamp is clean and filled, so I am going to light it.',
    ],
    dawn: [
      'The water keeps the light. Where the beam has rested the sea goes on shining by itself, like milk, for about as long as you can hold a breath, and the boats turn and follow it in as if they had always done it.',
      'Nobody mentioned this at the Board.',
      'There was a camera on the gallery rail, young Innes’s I should think, its shutter left open and the lens packed with snow. I cleared it, gave it the night, and developed the plate in the scullery sink. You can see everywhere I put the light, and every boat that came after it.',
      'There is one line on it that is not mine and not theirs. It goes out from our own landing, and north.',
    ],
  },
  2: {
    title: 'The chart is wrong',
    dusk: [
      'Slept until ten with my boots on.',
      'There is a chart of the reef in the table drawer. It has been rubbed out and drawn again so often that the paper has gone soft as cloth. The corrections are dated down the margin, from January 1889 to the 13th of this month, in ink, all in the same tidy hand.',
      'I took it up to the gallery at low water and went over it rock by rock. Two are not where he put them, and there is one I cannot find at all.',
      'So I will go by the lamp. If a crew can see a rock they will steer round it.',
      'Stell has hoisted a signal. They would like their boats back as well.',
    ],
    dawn: [
      'Drew the rocks in where I saw them. Then I sat and looked at how many times somebody else had done the same.',
    ],
  },
  3: {
    title: 'Fog',
    dusk: [
      'Fog since morning. I can hear the sea, but I am having to take it on trust.',
      'The horn would not sound, so I had it in pieces on the kitchen table. There was nothing wrong with it. Somebody had pushed a rag down its throat and tied it there, with twine, with a good knot.',
      'The rag is on the shelf and the horn is back together. It works. It is a good deal louder than I expected.',
      'I cannot think of an accident that ends in a knot.',
    ],
    dawn: [
      'After the last blast of the horn there was an echo. When it got light I went round the gallery twice, looking for what it could have come off.',
    ],
    dawnNoHorn: [
      'I never touched the horn all night. I kept looking at it. I would like to know who tied that knot.',
    ],
  },
  4: {
    title: 'Rain on the glass',
    dusk: [
      'Rain all day and the wind getting up. Found a locker of rockets behind the paraffin, dated 1894, most of them damp.',
      'There are boats going out tonight as well as coming in. The herring do not look at the weather, so nobody else can.',
      'I went looking for the three of them properly today. I had been putting it off. The rock is four hundred paces round. There are three graves on the lee side, none of them new. Otherwise it is me and some gulls.',
      'Their oilskins are gone from the pegs, and their sea-boots from the mat. Whatever it was, they dressed for it.',
    ],
    dawn: [
      'Rain stopped at six. Outbound boats dip their lanterns when they pass the rock. I did not know what it meant, the first time. It means thank you.',
    ],
  },
  5: {
    title: 'False lights',
    dusk: [
      'There is a fire on the headland where there is no house. It has been set low and shaded on one side, to look like a harbour, by somebody who knows how.',
      'My grandmother used to tell me about that. You hang a lantern where a ship will trust it, and in the morning you go down to the beach with a cart. I thought it had gone out with candles.',
      'It has been a bad winter for the fishing. I do not say that excuses it.',
      'People who do that sort of thing cannot stand to be looked at. I have a lamp that can be seen for twenty miles.',
    ],
    dawn: [
      'When it got light I put the telescope on that headland. They were going home along the shore. One of them was very small, and had to be carried.',
      'I will have a sack of meal left there.',
    ],
    dawnScared: [
      'They ran when the light touched them. One of them was very small, and had to be carried.',
      'I will have a sack of meal left on that headland.',
    ],
  },
  6: {
    title: 'The glass is falling',
    dusk: [
      'The glass has dropped half an inch since breakfast. I gave it a tap, and it dropped some more.',
      'I have lashed down everything that can be lashed. The gulls left at about two o’clock, all of them, without any fuss.',
      'There are ships that will be caught out in this. If one goes down there will be a boat, and the boat will have people in it, and they will be looking for a light. Any light. If there is nowhere nearer, they can come here.',
      'I have made soup.',
    ],
    dawn: [
      'I am going to write down what I saw, and then I am not going to read it again.',
      'In the worst of it, by the lightning, something went under the ships. It was a long way down and it was in no hurry. I counted eleven seconds between the front of it and the end.',
      'It did not touch anybody. I do not think it knew they were there.',
    ],
  },
  7: {
    title: 'The last night of the century',
    dusk: [
      'The wind dropped at noon, as if somebody had shut a door on it. Hard frost. It was hardly dark before the whole sky was green, and moving.',
      'Every boat on the coast wants to be in by midnight. They have hung lanterns in the rigging. From up here it looks like a town that has got to its feet and gone for a walk.',
      'The minister at Port Caul holds that the century has another year to run, and that it is Sunday. He is right on both counts and nobody is listening.',
      'I am to give them the horn at twelve.',
    ],
    dawn: [
      'At midnight Caul began it, and then Stell, and then every bell and horn between them, and I gave them ours. There was a melodeon going somewhere, and a lot of people singing Auld Lang Syne badly.',
      'Then they stopped, and it was very quiet, and something answered from underneath the rock.',
      'Three notes. They were ours, as near as it could manage.',
    ],
  },
  8: {
    title: 'Ice',
    dusk: [
      'It took me three goes to write the date.',
      'There is ice in the Sound, great rafts of it, coming down from the north and knocking together. Keep the small boats off it. Steamers can look after themselves.',
      'What went under the ships in the storm is in the water tonight, and it is not hiding. At dusk I laid the light to the left, and then to the right, and it came round after it each time, like an old horse that knows the road.',
      'It follows the light. Everything does. That would be all right if it were smaller. It does not like the horn.',
    ],
    dawn: [
      'I led it off with the lamp and it went where it was shown, quite politely. I do not know what I expected.',
    ],
    dawnHorn: [
      'I used the horn on it. It went down as if I had struck it.',
      'I thought I would feel better about that than I do.',
    ],
  },
  9: {
    title: 'The race',
    dusk: [
      'The reef moved this morning. I was in bed and heard it. Stone on stone, very low, and then the whole tower gave a shiver and was still. It was like lying in a house where somebody turns over in the next room.',
      'I have been saying to myself that the reef moves. Something moves it.',
      'The tide is running today as I have never seen a tide run, and there is a hole in it that you could lose a brig down. Keep them wide of that.',
    ],
    dawn: [
      'Slack water at five. The hole drew shut like a purse.',
      'It swam round the edge of it all night, and never once went in. It knows this water better than I do. I suppose it has had the time.',
    ],
  },
  10: {
    title: 'Thick',
    dusk: [
      'Fog again, as thick as it comes, and not a breath of wind.',
      'I wanted something to polish the horn with, so I took down the rag. It is not a rag. It is a man’s shirt, and folded in the pocket was a leaf torn out of this book. It can go back where it came from.',
      'I have let the horn down to half pressure. I do not want it to be a shout.',
    ],
    page: {
      from: 'Found in the horn',
      hand: 'crane',
      paragraphs: [
        '4 January 1889. It came in by the north gap at ten at night, following our beam. I watched the whole of it go by under the gallery. I was afraid of it, and I put out the lamp.',
        'I kept it out nine minutes. When I lit it again the creature was inside the reef and could not see the gap, and the brig Annet Grey, that had been steering by us, was on the rocks.',
        'I wrote that there was a fault in the lamp. There was no fault in the lamp.',
        'It has been eleven years looking for the way out. Rae has stopped the horn. The full blast frightens it, and to a low one it comes, and cries. Innes plays to it. It has never once been angry.',
        'I am old enough to be ashamed. Tonight I will take the boat and the hand lamp and go ahead of it, and show it the gap. The other two say they are coming whether I like it or not. I leave this in the horn, for whoever clears it.',
        'A. Crane, Principal Keeper. 14 December 1899.',
      ],
    },
    dawn: [
      'I sounded the horn low, and it came. It lay along the foot of the rock and did not stir while the boats went by.',
      'You could feel it in the stair rail. I think it was humming.',
    ],
    dawnNoHorn: [
      'I did not sound the horn. I had it ready all night. I found that I did not know what I would say.',
    ],
  },
  11: {
    title: 'Eleven years',
    dusk: [
      'My brother Davy was mate of the Annet Grey.',
      'Nan is his widow. Isa was born the spring after.',
      'I have not written that down before now because nobody has asked. I have put in for this post every winter since. I told them I liked the quiet. I wanted to see the lamp that failed, and the man who had the keeping of it, and I had a number of things ready to say to him.',
      'Eleven years ago tonight Davy was out there steering by this light, and so was that poor beast, and somebody took fright and put it out.',
      'It is blowing hard and there are ships due.',
      'I am not going to put it out.',
    ],
    dawnGhost: [
      'She came when I had taken the lamp off that piece of water. You could only see her where the light was not. A brig, with all her sail set, and the wind dead against her.',
      'I brought her in the same as any other. There were nine at the rail. One of them put up his hand, the way you do when you have only been gone for the afternoon.',
      'Then it was morning.',
      'I have entered her in the ledger. Eleven years late. Nine souls. Home.',
    ],
    dawn: [
      'She came when I had taken the lamp off that piece of water. She was there, and then she was on the rocks, and then she was coming down from the north again as if none of it had happened. I think she has been doing that for a long time.',
      'I could not get her in. But I know where she is now, and that is more than I knew yesterday.',
    ],
  },
  12: {
    title: 'Twelfth Night',
    dusk: [
      'Signalled every harbour on the coast to keep their boats in tonight. I said there was a fault in the lamp.',
      'It has been lying along the north side of the rock since yesterday. When I went down to the landing it blew, once, the way a horse does. It is old, I think. There are barnacles on it the size of my hat.',
      'The gap is a mile and a half off, behind three lines of rock. It cannot turn quickly, and I do not believe it can see anything but the lamp. But it will follow that. It always has.',
      'Crane had a hand lamp. I have the big one.',
      'One vessel due out.',
    ],
    dawn: [],
  },
};

// Said in place of the usual dawn page when too many are lost.
export const FAILED_TEXT = [
  ['{lost}. I have written the names in and I cannot look at the page.', 'I am going to tear it out and keep this night again.'],
  ['{lost}. There is nothing to say about it that is any use to them.', 'I would give a good deal to have tonight over again.'],
  ['{lost}. The lamp was sound. It was the keeper that was slow.', 'Again, then.'],
];

export const FAILED_LAST = ['It got light before we were through. You cannot lead anything anywhere with a lamp, in daylight. It went back down under the rock.', 'It has waited eleven years. Tonight, then.'];

// Added to a dawn page when something particular happened. First match in each group is used.
const LOSS_LINES = {
  dark: '{lost} went down out there, with no lamp lit and no name shown. I have had to leave that column blank.',
  one: ['{lost} did not come in. I have ruled a line through the name. It does not cover it.', '{lost} is not coming in. I kept the light on that water until it was too bright to matter.', 'I lost {lost}. I know to the yard where I should have had the light.', '{lost} was due and I was here. I cannot find a way round that.', 'We are {lost} short this morning. I have been through the list again and the list is right.'],
  many: ['{lost} did not come in. I have ruled the lines through as straight as I could.', 'I lost {lost}. I will be hearing about it for some time, mostly from myself.'],
};
const RESCUE_LINES = ['There are {n} people asleep in the kitchen, in every blanket we have. I have run out of mugs.', 'Had {n} of them up from the landing and round the stove before it was light. Nobody said very much. The soup went.', '{n} came up the landing steps last night, holding on to each other. I have never been so pleased to see a queue.'];
const RESCUED_ONE = 'One came up the landing steps last night, and sat by the stove until it was light. I did not ask about the other.';
const RESCUED_CROWD = 'There are {n} people on this rock. They are on the stair, in the store, in the boat shed and round the lens. I have never heard so many people be so quiet.';
const CLEAN_LINES = ['All in. I have drawn the line under the page and it is a straight one.', 'Every one of them home. I sat on the stair for a while and did nothing at all.', 'All home. I ate a whole tin of peaches, standing up.', 'All in. I slept, and did not dream about any of them.',
  'Every one of them in. I have put the red ink back in the drawer.', 'All home. I said so out loud, and felt foolish, and said it again.', 'None lost. I counted them twice, because I could.', 'Not one lost. I would like that noted somewhere, so I am noting it here.', 'All of them home. The kettle had boiled dry and I did not mind.', 'Not a name ruled through. The page looks very plain, and I have been looking at it.']; // never seven of them: see pick()
const REGULARS = {
  'Bonnie Jean': {
    lost: 'The Bonnie Jean was Geordie Rennie’s. He had his two boys with him.',
    saved: 'The Bonnie Jean is gone, but her boat got in, and Geordie Rennie was in it.',
    savedHere: 'The Bonnie Jean is gone, but Geordie Rennie is in my kitchen in a blanket. He sat a long time without a word, and then he asked was there any more soup.',
    home3: 'The Bonnie Jean has left a creel of haddock at the landing, and a slate with it. FOR THE LAMP. That is Geordie Rennie’s hand, or one of his boys’.',
  },
  'Annie Laurie': {
    lost: 'The Annie Laurie had the post aboard.',
    saved: 'The Annie Laurie is gone. Most of her people are safe, and one of them had put the mailbag inside his coat.',
  },
};

const listNames = (names) => {
  const dark = names.filter((s) => s === 'lugger').length; // they show no name either
  const n = names.filter((s) => s !== 'lugger').map((s) => `the ${s}`);
  if (dark) n.push(dark > 1 ? `${inWords(dark)} luggers` : 'a lugger');
  if (!n.length) return '';
  const joined = n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
  return joined[0].toUpperCase() + joined.slice(1);
};
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inWords = (n) => (n >= 0 && n < NUMBER.length ? NUMBER[n] : String(n));
const midSentence = (s) => s.replace(/^The /, 'the ');

// ctx: { failed, lost: [names], savedCrews: [names of lost ships whose people were saved], rescued: souls landed on the rock,
//        savedHere: [of those, the ones whose boat came to the rock], liner: { name, souls } of a lost liner, fireOut: the wreckers ran,
//        hornBlasts, hornOnCreature, ghostHome, clean, homeCounts: {name: times}, tries }
export function dawnText(n, ctx) {
  const T = NIGHT_TEXT[n];
  const lost = listNames(ctx.lost);
  const pick = (arr) => arr[(n * 7 + ctx.lost.length * 3 + (ctx.rescued || 0)) % arr.length];
  // A name can open a sentence or sit inside one: keep "The" only where it opens.
  const put = (s) => s.replace(/(^|[.] )\{lost\}/g, `$1${lost}`).replace(/\{lost\}/g, midSentence(lost));
  if (ctx.failed && !ctx.lost.length) return FAILED_LAST;
  if (ctx.failed) return FAILED_TEXT[(ctx.tries || 0) % FAILED_TEXT.length].map(put);

  const out = [];
  if (n === 11 && ctx.ghostHome) out.push(...T.dawnGhost);
  else if ((n === 3 || n === 10) && !ctx.hornBlasts) out.push(...T.dawnNoHorn);
  else if (n === 8 && ctx.hornOnCreature) out.push(...T.dawnHorn);
  else if (n === 5 && ctx.fireOut) out.push(...T.dawnScared);
  else out.push(...T.dawn);

  const extra = [];
  const told = ctx.lost.length === 1 && REGULARS[ctx.lost[0]] && ctx.savedCrews.includes(ctx.lost[0]); // the line about her says it already
  if (ctx.lost.length && !told) extra.push(put(ctx.lost.every((s) => s === 'lugger') ? LOSS_LINES.dark : pick(ctx.lost.length === 1 ? LOSS_LINES.one : LOSS_LINES.many)));
  if (ctx.liner) extra.push(`The ${ctx.liner.name} had ${ctx.liner.souls} people aboard. The column in this book is only ruled for two figures.`);
  for (const [name, lines] of Object.entries(REGULARS)) {
    if (ctx.lost.includes(name)) extra.push(!ctx.savedCrews.includes(name) ? lines.lost : (ctx.savedHere?.includes(name) && lines.savedHere) || lines.saved);
    else if (lines.home3 && ctx.homeCounts?.[name] === 3 && ctx.homeTonight?.includes(name)) extra.push(lines.home3);
  }
  if (ctx.rescued > 0) {
    const s = (ctx.rescued === 1 ? RESCUED_ONE : ctx.rescued > 40 ? RESCUED_CROWD : pick(RESCUE_LINES)).replace('{n}', inWords(ctx.rescued));
    extra.push(s[0].toUpperCase() + s.slice(1));
  }
  if (ctx.clean && n !== 11) extra.push(pick(CLEAN_LINES));
  return [...out, ...extra];
}

// Letters come over on the mail cutter. If she gets home on that night, the letter is there at the next dusk.
// If she is lost but her people are saved, it comes wet, with some of the words washed out. Otherwise it never comes.
export const LETTERS = {
  2: {
    from: 'Nan Muir, Port Caul', hand: 'nan',
    paragraphs: [
      'They were saying at the harbour that Merrow is lit again. I could have told them that. I have a window. Eleven nights it was dark, with half the town out in boats, and nobody could tell us why.',
      'Then they said there was a new keeper, and told me the name, and I had to sit down on a fish box.',
      'You might have said.',
      'Nan',
    ],
  },
  4: {
    from: 'Nan Muir, Port Caul', hand: 'nan',
    paragraphs: [
      'I am still angry, so this will be short.',
      'Isa wants to know have you a bed there or do you sleep in the lamp. I said keepers do not sleep. She said that is daft, everything sleeps. She is ten. She has his way of waiting for you to hear what you have just said.',
      'There is gingerbread in the tin, if the crew have left you any.',
      'Nan',
    ],
  },
  5: {
    from: 'Nan Muir, Port Caul', hand: 'nan',
    paragraphs: [
      'I have never asked what you think happened. I know what they wrote down. A fault in the lamp, nine minutes.',
      'I stood at the window last night with his watch and counted out nine minutes. It is a good deal longer than it sounds.',
      'If you ever find out, I would want to be told. Even if it was only somebody being careless. I would sooner have that than nothing.',
      'Nan',
    ],
  },
  7: {
    from: 'Nan Muir, Port Caul', hand: 'nan',
    paragraphs: [
      'We heard you at midnight. Everybody had stopped to listen. There was ours, and then Stell, and then you, and then another one after you that nobody could place.',
      'The minister says it was an echo. Isa says an echo does not wait its turn.',
      'I have forgiven you about half.',
      'A good New Year to you.',
      'Nan',
    ],
  },
  9: {
    from: 'Nan Muir, Port Caul', hand: 'nan',
    paragraphs: [
      'Isa has put a lamp in the back window, the one that looks out to you. I told her you would never see it from there, not with your own going.',
      'She said that is not what it is for.',
      'It is costing me a fortune in oil.',
      'Nan',
    ],
  },
  10: {
    from: 'Isa Muir, aged ten', hand: 'isa',
    paragraphs: [
      'Dear Keeper,',
      'Mother says I am to ask how you are. How are you.',
      'I have drawn what lives under your rock. A man at the harbour told me about it and he has seen the top. I gave it a kind face. Mother said what if it has not got one. I said it has been there my whole life and never done anything.',
      'Can it be let out.',
      'Isa Muir',
    ],
  },
};

// Places on the rock to look into by daylight. from: first day it can be visited (day n follows night n).
// needs: another place that must be read first. perk: a small practical find, so that curiosity never costs the player.
export const PLACES = [
  { id: 'kitchen', from: 1, name: 'The kitchen', hint: 'Three of everything.',
    text: ['They had washed up. Three plates, three mugs, the pan scoured and back on its nail. The stove was laid with paper and sticks, so that whoever came in cold would only have to strike a match.', 'People who are frightened do not do that.', 'I have wound the clock.'],
    perk: { regen: 1.07 }, found: 'A dry box of wicks behind the bread crock. The pressure comes back a little quicker.' },
  { id: 'store', from: 1, name: 'The oil store', hint: 'Paraffin, tools, a painted wall.',
    text: ['Two years of paraffin in drums, properly stacked. Every tool has its hook, and its outline painted on the wall behind it, so that you can see at a glance if something is missing.', 'Two things are missing. One is a spade, and it was at the back door with snow on it. The other is a hand lamp, and I have not found that.'],
    perk: { drain: 0.95 }, found: 'A tin of the good oil. The lamp burns a little longer.' },
  { id: 'boatshed', from: 2, name: 'The boat shed', hint: 'The doors are shut but not locked.',
    text: ['Chocks for two boats. One boat.', 'The other has left clean marks in the dust and a coil of good rope. They did not cut her loose. They untied her, and coiled the rope, and shut the doors after them.'],
    perk: { boatLife: 1.2 }, found: 'Blankets and a keg of biscuit, stowed for the lifeboats. Their people will hold out longer.' },
  { id: 'shelf', from: 2, name: 'Crane’s room', hint: 'A bed, a chair and a long shelf.',
    text: ['Every log since the light was built, 1861 to last year, a foot and a half of them to the decade. I ran my thumb along the spines without meaning anything by it, and it dropped into a gap.', '1889.'],
    perk: { seenLife: 1.2 }, found: 'His notes on the soundings. Crews remember the rocks you show them a little longer.' },
  { id: 'harmonium', from: 3, name: 'The parlour', hint: 'Somebody carried a harmonium up those steps.',
    text: ['There is a harmonium in the parlour, and the hymn book on it is open at For Those in Peril on the Sea.', 'In the margin, in pencil, somebody young has written out three notes, and under them: It likes this one.'],
    perk: { hornCool: 0.9 }, found: 'Spare leathers from the bellows. They fit the horn, near enough, and it recovers sooner.' },
  { id: 'graves', from: 4, name: 'The lee side', hint: 'Out of the wind, and swept.',
    text: ['Three graves on the lee side. Two are keepers, with their names. The third says A SAILOR, JAN. 1889.', 'There is old snow on the other two, and none on that one. The broom is still leaning on the wall.', 'I swept it again before I came in.'],
    perk: { glowLife: 1.04 }, found: null },
  { id: 'brass', from: 4, name: 'The lens frame', hint: 'Names scratched in the brass.',
    text: ['The keepers have been scratching their names in the brass of the lens frame since ’61, with the year, very neat.', 'Low down on the north side, where you would have to kneel, there is something that is not a name. It says 9 MIN. It has been gone over so many times that it is as deep as a groove.'],
    perk: { slew: 1.1 }, found: 'While I was down there I cleaned the bearing. The lamp turns easier.' },
  { id: 'charts', from: 6, name: 'The chart drawer', hint: 'It does not close properly.',
    text: ['Under the chart I have been using there are forty others. All of the reef, all dated, no two the same.', 'I held the lot by one edge and let them run off my thumb, the way you do with a child’s picture book, and the reef moved. It went round. It always went the same way round, and it always stopped at the north side, and waited, and started again.'],
    perk: { reach: 1.04 }, found: 'His sight lines, pencilled on the back. I can throw the beam a little further.' },
  { id: 'plates', from: 6, name: 'The plates, again', hint: 'All of them so far, drying in the rack.',
    text: ['Held the plates up to the window, all of them together.', 'There is a mark that is in every one. It is long, and very faint, and I had taken it for a flaw in the glass.', 'It is not in the same place twice.'],
    perk: { seenLife: 1.15 }, found: 'You can count the rocks in them, too. Crews remember the ones you show them a little longer.' },
  { id: 'northside', from: 8, name: 'The north side, at low water', hint: 'You can get down if you hold on.',
    text: ['There is a place on the north side, below the lamp, where the rock has been worn smooth, the way a doorstep is.', 'It goes up higher than I can reach, and it goes down as far as I can see.'],
    perk: { radius: 1.05 }, found: null },
  { id: 'log1889', from: 8, needs: 'shelf', name: 'A loose board', hint: 'It creaks every time I cross to the lens.',
    text: ['Found the log for 1889. It was under the lightroom floor, wrapped in oilcloth, exactly where a man would hear it creak every time he crossed to the lens.', '4 January. Light out nine minutes, 10.14 to 10.23. Fault in lamp.', 'It is the same tidy hand as all the rest, except that on the last word the nib has gone through the paper.'],
    perk: { drain: 0.95 }, found: null },
  { id: 'noon', from: 9, name: 'The gallery, at noon', hint: 'As high as the sun gets, at this time of year.',
    text: ['At noon, when there is no wind, you can see down into the water for about a minute.', 'It was asleep. It had its head against the rock, underneath the lamp, the way a calf will stand against a wall to be out of the weather.'],
    perk: { glowLife: 1.05 }, found: null },
  { id: 'drawing', from: 11, needsLetter: 10, name: 'Isa’s drawing', hint: 'It came folded in eight.',
    text: ['Pinned Isa’s drawing up in the lightroom, where I can see it from the lens.', 'She has got the number of fins wrong. The face is about right.'],
    perk: { regen: 1.06 }, found: null },
];

// The harmonium in the parlour can be played. The call is D, A, E, and Innes has pencilled it in the hymn book. from: the first day
// each reply can come. F sharp is the note that would make the call glad or sorry, and the score keeps it back until the creature
// is out; so does the harmonium. Whoever has finished the log once finds that the key speaks.
export const HARMONIUM = {
  call: [2, 9, 4], dead: 6, low: 60, high: 76,
  replies: [
    { from: 3, how: 'glass', text: 'The glasses on the dresser went on humming after I had stopped.' },
    { from: 7, how: 'under', text: 'It was a good moment before it came back, from under the floor. It had all three, and it held on to the last one.' },
    { from: 10, how: 'close', text: 'It had begun before I finished.' },
  ],
  deadKey: 'One of the black keys does not speak. I had the front off to look, and there is nothing wrong with it.',
  mended: 'The black key speaks. I had forgotten that it ever did not.',
};

// The names in the brass of the lens frame. At the very end the keeper's own goes in under them.
export const BRASS = [['Jn. Ross', 1861], ['Thos. Lockhart', 1864], ['Robt. Spence', 1872], ['A. Crane', 1881], ['Wm. Rae', 1890], ['P. Innes', 1898]];

// Lines that teach, spoken quietly at the foot of the screen. {touch} variants replace pointer wording on phones.
export const TEACH_BOAT = { when: 'lost:1', text: 'There is a boat in the water, and not much time. Draw her in to any harbour, or to the rock.' }; // on every night, until one has been brought in
export const TEACH = {
  1: [
    { when: 't:1.5', text: 'Move to aim the lamp.', touch: 'Touch the sea to aim the lamp.' },
    { when: 'enter:1', text: 'A boat. Press and hold on her, then draw her a way in to Port Caul.', touch: 'A boat. Touch her, then draw her a way in to Port Caul.' },
    { when: 'hail:1', text: 'She will follow the glow, the way you drew it. Take her wide of the rocks.' },
    { when: 'lose:1', text: 'The sea only holds the light a short while. Draw a little, let her catch up, draw again.' },
    { when: 'starve', text: 'The lamp is out of breath. Let go and the pressure comes back.' },
  ],
  2: [
    { when: 't:2', text: 'Red pennants are for Port Caul. Square yellow flags are for Stell.' },
    { when: 't:16', text: 'Some rocks only show when the lamp is on them. Looking costs nothing.', touch: 'Some rocks only show when the lamp is on them. Leave it be and it will sweep by itself.' },
  ],
  3: [{ when: 't:10', text: 'H sounds the horn. Every ship in earshot will stop for a few seconds.', touch: 'Sound the horn and every ship in earshot will stop for a few seconds.' }],
  4: [
    { when: 't:3', text: 'Blue swallowtails are outward bound. Send them north, to open sea.' },
    { when: 't:22', text: 'R fires a rocket. For a few seconds you can see everything.', touch: 'Fire a rocket and for a few seconds you can see everything.' },
  ],
  5: [{ when: 't:14', text: 'That fire is not a harbour. Put the lamp on it and hold it there.' }],
  8: [
    { when: 't:4', text: 'Small boats cannot take the ice.' },
    { when: 't:24', text: 'It follows the glow as well. Draw it off somewhere else, or use the horn.' },
  ],
  9: [{ when: 't:5', text: 'The race will drag a ship in. Take them the long way round.' }],
  10: [{ when: 't:12', text: 'Sound the horn low, and it will come to the rock, and wait.' }],
  11: [{ when: 'ghost', text: 'Some things you only see where the light is not.' }],
  12: [
    { when: 't:2', text: 'Touch the light to it, and it will follow. Go gently. It is very long.' },
    { when: 'scrape', text: 'Wide of the corners. The end of it has to come through too.' },
    { when: 'gate:1', text: 'That is the first. The horn will hold it, if you need to think.' },
    { when: 'gate:3', text: 'North. Keep it burning.' },
  ],
};

// The last page. ctx: { ghostHome, home, lost, soulsHome, letters }
export function endingText(ctx) {
  const p = [
    'Passed the north gap at twenty to seven, going well.',
    'It stopped, outside. I thought it had lost the light, so I kept the lamp burning. Then it sounded, the three notes, all the way through and in the right order, and it went down, and the whole sea lit up from underneath, as far out as I could see, and went on shining for some time after there was any reason to.',
    'There was a light ahead of it that was not mine. It was small, and low on the water, like a hand lamp in a boat. I watched it until the sun came up. It is on the plate, the same line as on the first one.',
  ];
  if (ctx.ghostHome) p.push('When it was light I went down to the stone on the lee side that says A SAILOR, JAN. 1889, and swept it, and scratched a name on it. I had to guess at the spelling he would have wanted. He never could decide.');
  p.push('The relief came at noon. Three men and a cat. They brought a note for me from Port Caul. It said: ' + (ctx.letters?.[7] === 'dry' ? 'That is the other half. ' : '') + 'Come and have your dinner. Nan.');
  p.push('The new Principal Keeper asked if there was anything to report.');
  p.push('5 January 1900. Wind west, light. Lamp sound. All well.');
  return p;
}
// The line that closes the ledger.
export const LAST_ENTRY = { id: 'merrow', name: 'Merrow', kind: 'merrow', from: 'under the rock', to: 'sea', souls: 1, cargo: '', outcome: 'home', note: 'Eleven years late' };

export const ENDLESS_TEXT = {
  title: 'The long dark',
  dusk: ['There is no dawn on this page and no date at the top of it. They will keep coming for as long as you can bring them in.', 'Three lost, and the lamp goes out.'],
  daily: ['The same sea for every keeper tonight, and a different one tomorrow.', 'Three lost, and the lamp goes out.'],
};
