// What is still here the next time: the chart that was on the table, and a drawer of twelve. Kept as codes, the same ones that are
// sent to other people, and read back with the same suspicion. Without storage the drawer still works for as long as the page is open.
import { decode, encode } from './code.js';

const KEY = 'merrow-light.table.v1';
export const DRAWER_MOST = 12;

export function createShelf() {
  let now = '', charts = [], lasting = true;
  const line = (v) => typeof v === 'string' && v.length < 2000 && !!decode(v);
  try {
    const was = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (line(was.now)) now = was.now;
    if (Array.isArray(was.charts)) charts = [...new Set(was.charts.slice(0, 60).filter(line))].slice(0, DRAWER_MOST);
  } catch { /* nothing kept, or nothing that can be read: begin with an empty drawer */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ now, charts })); lasting = true; } catch { lasting = false; } };

  return {
    get lasting() { return lasting; },          // false when this browser keeps nothing
    get now() { return now ? decode(now) : null; },
    get charts() { return charts; },
    lay(chart) { const code = encode(chart); if (code !== now) { now = code; save(); } },
    has: (chart) => charts.includes(encode(chart)),
    // Puts a chart in at the front. False when the drawer is full.
    put(chart) {
      const code = encode(chart);
      if (charts.includes(code)) return true;
      if (charts.length >= DRAWER_MOST) return false;
      charts = [code, ...charts];
      save();
      return true;
    },
    throwOut(code) { charts = charts.filter((c) => c !== code); save(); },
  };
}
