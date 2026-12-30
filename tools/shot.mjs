// Screenshot a page of this project.
//   node tools/shot.mjs <path> <out.png> [--w 1280] [--h 720] [--dpr 1] [--mobile] [--reduced]
//        [--ready "js expression"] [--wait ms] [--eval "js"] [--after ms] [--timeout ms] [--seq count,ms]
// Prints page console output and errors. --ready polls until truthy (default: window.__ready !== false).
import { openPage } from './browser.mjs';
const [path, out, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) { const k = rest[i].slice(2); const v = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true; opt[k] = v; }
const s = await openPage(path, { width: +(opt.w || 1280), height: +(opt.h || 720), dpr: +(opt.dpr || 1), mobile: !!opt.mobile, reducedMotion: !!opt.reduced });
try {
  await s.page.waitForFunction(opt.ready || 'window.__ready !== false', null, { timeout: +(opt.timeout || 60000), polling: 100 });
  if (opt.wait) await s.page.waitForTimeout(+opt.wait);
  if (opt.eval) { const r = await s.page.evaluate(opt.eval); if (r !== undefined) console.log('eval ->', JSON.stringify(r)?.slice(0, 4000)); }
  if (opt.after) await s.page.waitForTimeout(+opt.after);
  const [n, gap] = String(opt.seq || '1,0').split(',').map(Number);
  for (let i = 0; i < n; i++) {
    const file = n > 1 ? out.replace(/(\.\w+)$/, `-${String(i).padStart(2, '0')}$1`) : out;
    await s.page.screenshot({ path: file, timeout: 90000 });
    console.log('wrote', file);
    if (gap && i < n - 1) await s.page.waitForTimeout(gap);
  }
  console.log(s.problems.length ? `${s.problems.length} problem(s) on the page` : 'no page problems');
} catch (e) { console.log('SHOT FAILED:', e.message.split('\n')[0]); process.exitCode = 1; } finally { await s.close(); }
