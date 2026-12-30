// Progress. Kept in localStorage straight away; mirrored to the viewer's private row in the artifact database when that is offered,
// so the same watch can be carried on from another device. Everything works with neither.
//
// The same log can be open in two tabs or on two devices, and two people can share a browser. So every copy is looked at again
// before it is written over. One that has changed since this page last saw it has grown apart from ours, and then the log that got
// further is the one to go on with. It is held back until the game is between nights: nothing changes under anybody's hands.
const KEY = 'merrow-light.save.v1', BESTS = 'merrow-light.bests.v1', SETTINGS = 'merrow-light.settings.v1';
const PATIENCE = 30000, AGAIN = 20000, TRIES = 5; // ms to wait for an answer, ms before asking again (doubling), and how often
const HOPELESS = ['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error'];

export const DEFAULT_SETTINGS = { master: 0.8, music: 0.7, sfx: 0.8, ambience: 0.8, quality: 'auto', calmFlashes: false, reducedMotion: null, plainLog: false, largeText: false, difficulty: 'steady', alwaysNames: false, latch: false };

export const newSave = () => ({
  v: 1, night: 1, stage: 'dusk',  // stage: 'dusk' (about to keep this night) or 'day' (night-1 kept, hours to spend)
  hours: 0, levels: {}, placesRead: [], letters: {},   // letters: { night: 'dry' | 'wet' }
  ledger: [],                     // every vessel so far: { night, name, kind, from, to, souls, cargo, outcome }
  nights: {},                     // { [n]: { lamps: [b,b,b], home, lost, soulsHome, soulsLost } }
  tries: {}, ghostHome: false, boatIn: false, signed: '', // boatIn: a lifeboat has been brought in before
  finished: false, closed: false, // the twelfth night kept; the last page read to its end
  who: '',                        // whose log it is, once the host has said who is playing
  startedAt: 0, savedAt: 0,       // which log it is, and which copy of it
  torn: [],                       // the logs torn up for this one: [startedAt, how far it had got]
});

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private browsing: play on without saving */ } };
const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const drawer = (key, who) => `${key}.${who}`; // where the things of somebody else who plays in this browser are put by

const valid = (s) => !!s && s.v === 1 && Number.isInteger(s.night) && s.night >= 1 && s.night <= 12 && Array.isArray(s.ledger);
// In localStorage a log also says which copy in the row it has grown from (base).
function unpack(r) {
  if (!valid(r)) return null;
  const { base = 0, ...save } = r;
  return { save: { ...newSave(), ...save }, base };
}

const reach = (s) => (s.finished ? 99 : s.night + (s.stage === 'dusk' ? 0.5 : 0));
const tornFor = (old, later) => old.startedAt !== later.startedAt && (later.torn || []).some(([id, got]) => id === old.startedAt && reach(old) <= got);
// Of two logs that have grown apart: one that was torn up gives way to the one begun in its place, then the one that got further
// counts, then the later one.
function pick(a, b) {
  if (!a || !b) return a || b;
  if (tornFor(a, b) !== tornFor(b, a)) return tornFor(a, b) ? b : a;
  if (reach(a) !== reach(b)) return reach(a) > reach(b) ? a : b;
  return (a.savedAt || 0) >= (b.savedAt || 0) ? a : b;
}

// The better of everything; of tonight's sea only the latest day is kept.
const dayOf = (b) => Number(Object.keys(b?.daily || {})[0]) || 0;
function better(a, b) {
  const day = Math.max(dayOf(a), dayOf(b)), most = (f) => Math.max(Number(f(a)) || 0, Number(f(b)) || 0);
  return { endless: most((x) => x?.endless), daily: day ? { [day]: most((x) => x?.daily?.[day]) } : {}, finished: !!(a?.finished || b?.finished) }; // finished: whether any log ever was
}

// An answer from the host, or a refusal if it never comes.
const soon = (promise) => new Promise((ok, no) => {
  const timer = setTimeout(no, PATIENCE, { code: 'unavailable' });
  timer.unref?.();
  promise.then(ok, no).finally(() => clearTimeout(timer));
});

export function createStore() {
  const mine = unpack(read(KEY));
  let base = mine?.base || 0;               // the copy in the row from which our log has grown, by its savedAt
  let wrote = mine?.save.savedAt || 0;      // the copy in localStorage that this page knows of
  let found = null;                         // { save, base }: a log to go on with instead, as soon as there is a moment
  let me = '', row = null, tell = () => {}; // who is playing, their private row, and whom to tell of a find
  let wanted = false, busy = false, tries = 0, timer = 0;

  const foreign = () => !!me && !!store.save?.who && store.save.who !== me;
  const take = (other) => !(found && pick(found.save, other.save) === found.save) && !!(found = other);
  const hold = (other) => { if (take(other)) tell(); };

  // What another page of this browser has written since we last looked, if that is the log to go on with.
  function glance() {
    const there = unpack(read(KEY));
    if (!there || there.save.savedAt === wrote || (me && there.save.who && there.save.who !== me)) return null;
    return pick(there.save, store.save) === there.save ? there : null;
  }
  // Into this browser. What it says there now is only written over if it is an older copy, or put by if it is somebody else's.
  function stow() {
    const there = unpack(read(KEY));
    if (there?.save.who && there.save.who !== (store.save?.who || me)) write(drawer(KEY, there.save.who), { ...there.save, base: there.base });
    write(KEY, store.save && { ...store.save, base });
    wrote = store.save?.savedAt || 0;
  }
  function keep() {
    const other = glance();
    if (other) hold(other); else stow();
  }

  // The row is looked at before every write. A cached answer does not count: it may be older than what is really there.
  async function exchange() {
    const snap = await soon(row.get());
    if (snap.metadata?.fromCache) throw { code: 'unavailable' };
    const kept = (snap.exists && snap.data()) || {}, theirs = unpack(parse(kept.save));
    if (kept.bests) raise(parse(kept.bests));
    if (theirs) theirs.save.who = me; // it is a private row, whatever it says in it
    if (store.save && !store.save.who) store.save.who = me; // begun before anybody had said who was playing
    if (theirs && !foreign() && theirs.save.savedAt === store.save?.savedAt) base = theirs.save.savedAt;
    else if (theirs && theirs.save.savedAt !== base && (foreign() || pick(theirs.save, store.save) === theirs.save)) hold({ save: theirs.save, base: theirs.save.savedAt });
    const ours = found || foreign() ? null : store.save;
    const next = { save: ours ? JSON.stringify(ours) : kept.save ?? null, savedAt: ours ? ours.savedAt : kept.savedAt ?? 0, bests: JSON.stringify(store.bests) };
    if (next.save === (kept.save ?? null) && next.bests === kept.bests) return;
    await soon(row.set(next));
    if (ours) { base = next.savedAt; keep(); }
  }
  async function sync() { // one at a time, and always the latest
    wanted = true;
    if (busy || !row) return;
    busy = true;
    clearTimeout(timer);
    try {
      while (wanted) { wanted = false; await exchange(); }
      tries = 0;
    } catch (e) { // out of reach: the copy in this browser stands
      if (!HOPELESS.includes(e?.code) && tries < TRIES) { timer = setTimeout(sync, AGAIN * 2 ** tries++); timer.unref?.(); }
    } finally { busy = false; }
  }

  function raise(more) {
    const there = read(BESTS), who = me || there?.who || '', theirs = there?.who && there.who !== who;
    if (theirs) write(drawer(BESTS, there.who), there);
    store.bests = better(theirs ? store.bests : better(store.bests, there), more);
    write(BESTS, { ...store.bests, who });
  }

  const store = {
    save: mine?.save ?? null,
    settings: { ...DEFAULT_SETTINGS, ...(read(SETTINGS) || {}) },
    bests: better(read(BESTS), null),

    // A new log. The one there is now is torn up for it, on purpose: that is written down, so that no other copy of it comes back.
    begin() {
      const old = store.save, save = { ...newSave(), startedAt: Date.now() };
      if (old) save.torn = [...(old.torn || []), [old.startedAt, reach(old)]].slice(-20);
      store.commit(save);
    },
    commit(save) {
      save.savedAt = Math.max(Date.now(), wrote + 1, (store.save?.savedAt || 0) + 1);
      save.who ||= me;
      store.save = save;
      keep();
      sync();
    },
    setSetting(key, value) { store.settings[key] = value; write(SETTINGS, store.settings); },
    setBest(kind, value, day) { raise(kind === 'daily' ? { daily: { [day]: value } } : { [kind]: value }); sync(); },

    // Ask the page's host for private storage. Whenever a log turns up that got further than ours, here or later, it is held until
    // settle() is called, and onFound() says that there is one.
    async connect(onFound) {
      tell = onFound;
      globalThis.addEventListener?.('storage', (e) => { const other = e.key === KEY && glance(); if (other) hold(other); });
      try {
        const use = globalThis.claude?.use;
        const [db, user] = use ? await Promise.all([use('db'), use('user')]) : [];
        me = (db && user && await user.id()) || '';
        if (!me) return;
        row = db.doc(`data/users/${me}/save`);
        const b = read(BESTS);
        if (b?.who && b.who !== me) { // somebody else has played here
          write(drawer(BESTS, b.who), b);
          store.bests = better(read(drawer(BESTS, me)), null);
          write(BESTS, { ...store.bests, who: me });
        }
        if (foreign()) tell();
      } catch { return; } // no storage here: this browser's own is enough
      await sync();
    },
    look: () => { if (row) sync(); }, // somebody is back at this page: things may have moved on elsewhere

    // Called between nights: takes up a log that was found, if it is still the one to go on with.
    settle() {
      if (foreign()) {
        const own = unpack(read(drawer(KEY, me)));
        store.save = own?.save ?? null;
        base = own?.base ?? 0;
        stow();
      }
      const other = glance();
      if (other) take(other);
      if (found) {
        const { save, base: from } = found;
        found = null;
        if (pick(save, store.save) === save) { store.save = save; base = from; stow(); }
      }
      if (row) sync();
    },
  };
  return store;
}
