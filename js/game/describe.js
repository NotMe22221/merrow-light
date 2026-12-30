// Plain words for dates, weather and results, the way a keeper would enter them.
import { TAU } from '../core/math.js';

const POINTS = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'];
const by = (v, table) => table.find(([limit]) => v <= limit)[1];

// windDir is the heading the wind blows toward; a wind is named for where it comes from.
export function windWords(w) {
  if (w.windSpeed < 0.06) return 'None';
  const from = (((w.windDir + Math.PI) % TAU) + TAU) % TAU;
  const point = POINTS[Math.round(from / (TAU / 8)) % 8];
  return `${point}, ${by(w.windSpeed, [[0.2, 'light'], [0.4, 'moderate'], [0.6, 'fresh'], [0.8, 'strong'], [9, 'storm']])}`;
}
export const seaWords = (w) => by(w.sea, [[0.12, 'Smooth'], [0.25, 'Slight'], [0.42, 'Moderate'], [0.62, 'Rough'], [0.82, 'Very rough'], [9, 'High']]);
export function skyWords(night) {
  const w = night.weather;
  if (night.look === 'aurora') return 'Clear, hard frost';
  if (w.fog > 0.55) return 'Thick fog';
  if (night.look === 'storm') return 'Not worth looking at';
  if (w.fog > 0.25) return 'Fog in banks';
  if (w.rain > 0.5) return 'Heavy rain';
  if (w.rain > 0.1) return 'Rain';
  if (w.snow > 0.5) return 'Snow';
  if (w.snow > 0.15) return 'Flurries';
  return w.moon > 0.5 ? 'Clear' : 'Dark, no moon'; // no word about the moon: it was new on the first of January 1900
}
export const conditions = (night) => [
  { label: 'Wind', value: windWords(night.weather) },
  { label: 'Sea', value: seaWords(night.weather) },
  { label: 'Sky', value: skyWords(night) },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Night n of the watch begins on the evening of 25 December 1899 + (n - 1).
export const watchDate = (n) => (n <= 7 ? `${24 + n} December 1899` : `${n - 7} January 1900`);
export const todayWords = (d = new Date()) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
export const dayWords = (seed) => `${seed % 100} ${MONTHS[Math.floor(seed / 100) % 100 - 1]}`; // the day a daySeed stands for
export const daySeed = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

export function duration(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return m ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`;
}
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export function shareText({ daily, home, lost, survived, date }) {
  return [`Merrow Light, ${daily ? `the sea of ${date}` : 'the long dark'}`, `${count(home, 'ship', 'ships')} home, ${lost} lost`, `Kept the lamp for ${duration(survived)}`].join('\n');
}

// What gets scratched along the foot of a glass plate.
export function plateCaption(n, night, tally) {
  if (!n) return `${night.title || 'Merrow Rock'}. ${tally.lost ? `${tally.home} in, ${tally.lost} lost.` : 'All in.'}`; // a night of the player's own
  const date = n <= 7 ? `${24 + n} Dec. 1899` : `${n - 7} Jan. 1900`;
  if (n === 12) return `${date}. Clear. One out.`;
  const sky = skyWords(night).replace('Not worth looking at', 'Storm');
  return `${date}. ${sky}. ${tally.lost ? `${tally.home} in, ${tally.lost} lost.` : 'All in.'}`;
}
// A file name for a print or a film of a night, with nothing in it that a file system would mind.
export const pictureName = (night, ext) => `Merrow Light, ${night.id ? `night ${night.id}` : String(night.title || '').replace(/[^\p{L}\p{N} ,'’-]/gu, '').trim() || 'my own night'}.${ext}`;
// Written across the foot of the film of a night.
export function filmCaption(night, { kind, tally, survived }) {
  const home = count(tally.home, 'ship home', 'ships home'), lost = tally.lost ? `${tally.lost} lost` : 'none lost';
  if (kind === 'endless' || kind === 'daily') return { title: kind === 'daily' ? 'Tonight’s sea' : 'The long dark', line: `${home}. Kept for ${duration(survived)}.` };
  if (night.id === 12) return { title: 'Twelfth Night', line: '5 January 1900. One out.' };
  return { title: night.title, line: `${night.id ? `${watchDate(night.id)}. ` : ''}${home}, ${lost}.` };
}
