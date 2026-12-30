// Keeping something among the player's own files: one button that asks once, and then says how it went.
import { h } from './dom.js';

// save() must be called straight from the click, or the browser will not allow it. It resolves to 'saved', 'declined' or 'failed'.
export function keepButton(label, save) {
  const button = h('button.sea-act.quiet', {
    onclick: () => {
      if (button.getAttribute('aria-disabled')) return;
      const asked = save();
      button.setAttribute('aria-disabled', 'true');
      Promise.resolve(asked).catch(() => 'failed').then((how) => {
        if (how === 'declined') { button.removeAttribute('aria-disabled'); return; }
        button.classList.add('done');
        words.textContent = how === 'saved' ? 'Saved.' : 'It would not save here.';
      });
    },
  });
  const words = h('span', { role: 'status' }, label);
  button.append(words);
  return button;
}
