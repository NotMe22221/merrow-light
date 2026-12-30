// Pause and settings.
//
// Pause: the shutters of the lamp come down over the sea, and a list on them. Settings: a printed form from the Board, to be
// filled in with a pen. The word that is chosen gets a ring round it, the box a tick; every mark counts as soon as it is made.
import { h, entry, walk, newId } from './dom.js';
import { inkRing, inkTick } from './marks.js';

const SLATS = 9;

// What the watch is called, and what leaving it costs.
const KINDS = {
  campaign: (n) => [`Night ${n}`, 'Start the night again', ['This night starts from dusk next time', 'Dusk again next time']],
  replay: (n) => [`Night ${n}, kept again`, 'Start the night again', ['The log stays as it is', 'The log stays as it is']],
  chart: () => ['A night of your own', 'Start the night again', ['Back to the title', 'Back to the title']],
  endless: () => ['The long dark', 'Start again', ['This one will not be counted', 'It will not be counted']],
  daily: () => ['Tonight’s sea', 'Start again', ['This one will not be counted', 'It will not be counted']],
};

export function pause(ctx, { n, kind = 'campaign' }) {
  const [where, again, cost] = (KINDS[kind] || KINDS.campaign)(n);
  const heading = newId('pause');
  const go = (hook, sound = 'press', ...args) => () => { ctx.sound(sound); ctx.hook(hook, ...args); };
  const back = entry('Back to the lamp', ctx.touch ? '' : ['P', 'P'], go('onResume'), '.first');
  const list = h('nav.pause-list', { 'aria-labelledby': heading }, back,
    entry(again, ['As if none of it had happened', 'From the start'], go('onRestart')),
    entry('Settings', '', go('onOpen', 'page', 'settings')),
    entry('Leave the watch', cost, go('onQuit', 'back')));
  const el = h('section.screen.pause', { tabindex: -1, 'aria-labelledby': heading },
    h('div.slats', { 'aria-hidden': 'true' }, Array.from({ length: SLATS }, (_, i) => h('i', { style: { '--i': i } }))),
    h('header', h('h1', { id: heading }, 'Paused'), h('p', `${where}. Nothing out there will move until you are back.`)),
    list,
    h('p.small-print', ctx.touch
      ? 'Touch the sea to burn the lamp, and draw with it. Lift your finger and the lamp gets its breath back.'
      : 'Aim with the pointer or the arrow keys. Hold the button or the space bar to burn. H for the horn, R for a rocket.'));
  const resume = () => { back.click(); return true; };
  return { el, focus: () => back, enter: resume, escape: resume, key: (e) => ((e.key === 'p' || e.key === 'P') && !e.repeat ? resume() : walk(list, e)) };
}

// --- The form ---------------------------------------------------------------------------------------
export function settings(ctx, { values, from }) {
  const heading = newId('settings');
  const set = (key, value) => ctx.hook('onSetting', key, value);

  // A printed scale from nothing to full, with a mark that slides.
  const scale = (key, label) => {
    const id = newId('scale'), now = Math.round((values[key] ?? 0) * 10);
    const say = (v) => (v === 0 ? 'off' : v === 10 ? 'full' : `${v} of 10`);
    const input = h('input', {
      id, type: 'range', min: 0, max: 10, step: 1, value: now, 'aria-valuetext': say(now),
      oninput: () => { const v = Number(input.value); input.setAttribute('aria-valuetext', say(v)); set(key, v / 10); if (key !== 'music') ctx.sound('tick'); },
    });
    return h('div.scale-row', h('label', { for: id }, label), h('span.scale', input));
  };
  // One of several words, ringed. about: a sentence for each, or nothing.
  const oneOf = (key, legend, options) => {
    const name = newId(key);
    return options.map(([value, word, about]) => h(`label.ringed${about ? '.with-about' : ''}`,
      h('input', { type: 'radio', name, value, checked: values[key] === value, onchange: () => { set(key, value); ctx.sound('pen'); } }),
      h('span.ringed-word', word, inkRing(key + value)), about && h('span.about', about)));
  };
  // Yes or no: a box, ticked.
  const tick = (key, label, about, on = values[key]) => {
    const id = about && newId('about');
    return h('label.ticked', h('input', { type: 'checkbox', checked: !!on, 'aria-describedby': id, onchange: (e) => { set(key, e.target.checked); ctx.sound('pen'); } }),
      h('span.box', inkTick()), h('span', label, about && h('span.about', { id }, about)));
  };
  const part = (legend, ...kids) => h('fieldset', h('legend', legend), kids);

  const done = h('button.act', { onclick: () => { ctx.sound('back'); ctx.hook('onOpen', from || 'title'); } }, 'Done');
  const el = h('section.screen.paged.settings', { tabindex: -1, 'aria-labelledby': heading },
    h('div.form',
      h('header.form-head', h('h1', { id: heading }, 'Settings'), h('p', { 'aria-hidden': 'true' }, 'Form 40. To be filled in by the keeper.')),
      h('div.form-cols',
        h('div',
          part('Sound', scale('master', 'Everything'), scale('music', 'Music'), scale('sfx', 'Bells, horn and lamp'), scale('ambience', 'Wind and sea')),
          part('How hard the nights are', oneOf('difficulty', 'How hard the nights are', [
            ['gentle', 'Gentle', 'Ships come slower and two more may be lost. Time slows while the lamp is burning.'],
            ['steady', 'Steady', 'The nights as they were written.'],
            ['hard', 'Hard', 'Ships come faster, one fewer may be lost, and the lamp is slower to get its breath back.'],
          ]), h('p.about', 'It counts from the next night you start. The long dark and tonight’s sea are always steady, so that they can be compared.'))),
        h('div',
          part('Picture', h('div.ringed-row', { role: 'radiogroup', 'aria-label': 'Picture quality' }, oneOf('quality', 'Picture', [['auto', 'Automatic'], ['low', 'Low'], ['mid', 'Middling'], ['high', 'High']])),
            tick('calmFlashes', 'Calm flashes', 'Lightning swells and fades instead of striking.'),
            tick('reducedMotion', 'Less motion', 'The camera keeps still and pages do not turn.', values.reducedMotion ?? ctx.still)),
          part('Reading and handling',
            tick('plainLog', 'The log in plain type', 'For anyone who cannot read my writing.'),
            tick('largeText', 'Larger type'),
            tick('alwaysNames', 'Always show the ships’ names'),
            !ctx.touch && tick('latch', 'Press once to burn, again to stop', 'For anyone who would rather not hold a button down.')))),
      h('div.form-foot', done)));
  return { el, enter: () => { done.click(); return true; }, escape: () => { done.click(); return true; } };
}
