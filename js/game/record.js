// Watches one night go by and remembers what the log, the ledger and the save need to know about it.
export function createRecord(night) {
  const rec = {
    hornBlasts: 0, hornOnCreature: false, ghostHome: false, fireOut: false, rescued: 0,
    boatOf: {}, savedCrewIds: new Set(), landedHere: new Set(),
    event(ev, state) {
      if (ev.type === 'horn') { rec.hornBlasts++; if (state.creature && night.id < 10) rec.hornOnCreature = true; }
      else if (ev.type === 'ghost:home') rec.ghostHome = true;
      else if (ev.type === 'wrecker:scare') rec.fireOut = true;
      else if (ev.type === 'boat:launch') rec.boatOf[ev.id] = ev.of ?? ev.ship ?? null;
      else if (ev.type === 'boat:home') {
        const ship = rec.boatOf[ev.id];
        if (ship) rec.savedCrewIds.add(ship);
        if (ev.haven !== 'rock') return;
        rec.rescued += ev.souls || 0;
        if (ship) rec.landedHere.add(ship);
      }
    },
    // Rows for the ledger, plus the facts dawnText() wants.
    close(state, { failed, tries, homeCounts }) {
      const rows = state.ledger.map((r) => ({ ...r, night: night.id, outcome: r.outcome ?? 'late' }));
      const lostRows = rows.filter((r) => r.outcome === 'lost');
      const homeTonight = rows.filter((r) => r.outcome === 'home').map((r) => r.name);
      const named = (r) => (r.name === 'No name shown' ? 'lugger' : r.name);
      const T = state.tally;
      const allHome = rows.every((r) => r.outcome === 'home');
      return {
        rows,
        lamps: [!failed, !failed && T.lost === 0, !failed && allHome],
        soulsHome: T.soulsHome, soulsLost: T.soulsLost, home: T.home, lost: T.lost,
        savedCrewIds: rec.savedCrewIds,
        text: {
          failed, tries, lost: lostRows.map(named),
          savedCrews: lostRows.filter((r) => rec.savedCrewIds.has(r.id)).map(named), savedHere: lostRows.filter((r) => rec.landedHere.has(r.id)).map(named),
          liner: lostRows.find((r) => r.kind === 'liner'), fireOut: rec.fireOut,
          rescued: rec.rescued, hornBlasts: rec.hornBlasts, hornOnCreature: rec.hornOnCreature, ghostHome: rec.ghostHome,
          clean: T.lost === 0 && rows.length > 0, homeTonight,
          homeCounts: Object.fromEntries(homeTonight.map((n) => [n, (homeCounts[n] || 0) + 1])),
        },
      };
    },
  };
  return rec;
}
