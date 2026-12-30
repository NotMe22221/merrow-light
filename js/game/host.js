// What the page's host can do for the game beyond showing it: put a picture among the player's own files, and keep a board of
// tonight's sea that everyone who can open the page reads. Both may be missing (opened as a plain file, signed out, a visitor
// from outside), and then the game simply does not offer them.
const use = async (name) => { try { return (await globalThis.claude?.use?.(name)) ?? null; } catch { return null; } };

export function createHost() {
  let downloads = null;
  use('downloads').then((d) => { downloads = d; });
  let who = null; // { db, user, me } once known
  const known = (async () => {
    const [db, user] = await Promise.all([use('db'), use('user')]);
    if (!db || !user) return null;
    try { const me = await user.id(); return me ? (who = { db, user, me }) : null; } catch { return null; }
  })();

  const nameOf = (people, id, me) => people[id]?.name || (id === me ? 'You' : 'Another keeper');

  // Charts other keepers have left out for anyone to try: one each. What they wrote is untrusted, the reader checks it; whose it is
  // comes from where it lies, never from what it says.
  async function charts() {
    const { db, user, me } = who;
    const snap = await db.collection('charts').orderBy('at', 'desc').limit(60).get();
    const list = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter((c) => typeof c.code === 'string' && c.code.length < 4000);
    const people = list.length ? await user.profiles(list.map((c) => c.id)) : {};
    return list.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)).map((c) => ({ name: nameOf(people, c.id, me), title: String(c.title || '').slice(0, 60), code: c.code, you: c.id === me }));
  }

  async function rows(day) {
    const { db, user, me } = who;
    const snap = await db.collection('keepers').where('day', '==', day).orderBy('home', 'desc').limit(20).get();
    const list = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter((r) => Number.isFinite(r.home) && r.home >= 0 && r.home < 1000);
    const people = list.length ? await user.profiles(list.map((r) => r.id)) : {};
    return list.map((r) => ({ name: nameOf(people, r.id, me), home: r.home, lost: Number(r.lost) || 0, you: r.id === me }))
      .sort((a, b) => b.home - a.home || a.lost - b.lost).slice(0, 10);
  }

  // Both resolve to 'saved', 'declined' or 'failed'. Call them from a click.
  async function saveFile(data, filename) {
    if (!downloads || !data) return 'failed';
    try { await downloads.save({ filename, data }); return 'saved'; } catch (e) { return e?.code === 'declined' ? 'declined' : 'failed'; }
  }
  async function savePicture(canvas, filename) {
    if (!downloads) return 'failed';
    return saveFile(await new Promise((done) => canvas.toBlob(done, 'image/png')), filename);
  }

  return {
    get canSave() { return !!downloads; },
    saveFile, savePicture,
    library: {
      async read() { await known; if (!who) return null; try { return await charts(); } catch { return null; } },
      async pin(title, code) {
        await known;
        if (!who) return null;
        try { await who.db.doc(`charts/${who.me}`).set({ title: String(title).slice(0, 60), code: String(code), at: Date.now() }); return await charts(); } catch { return null; }
      },
    },
    board: {
      // Everyone's best for the day, best first; null when there is no board to read.
      async read(day) {
        await known;
        if (!who) return null;
        try { return await rows(day); } catch { return null; }
      },
      // One row for each keeper, for the latest day they chalked up, and only when they ask for it.
      async write(day, { home, lost, survived }) {
        await known;
        if (!who) return null;
        const ref = who.db.doc(`keepers/${who.me}`);
        try {
          const kept = await ref.get(), was = kept.data();
          if (kept.metadata?.fromCache) return null; // out of touch: there may be a better one on the board already
          if (!was || !(was.day >= day) || (was.day === day && (home > was.home || (home === was.home && lost < was.lost)))) await ref.set({ day, home, lost, survived: Math.round(survived) });
          return await rows(day);
        } catch { return null; }
      },
    },
  };
}
