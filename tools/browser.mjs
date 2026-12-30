// Shared Playwright setup: opens a page of this project with the CDN copy of three.js served from node_modules.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { startServer, ROOT } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export async function openPage(path, opts = {}) {
  const { width = 1280, height = 720, dpr = 1, mobile = false, quiet = false, reducedMotion = false } = opts;
  const srv = await startServer(0);
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: mobile, isMobile: mobile,
    reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => {
    if (/GPU stall due to ReadPixels|GL_CLOSE_PATH_NV/.test(m.text())) return;
    if (['error', 'warning'].includes(m.type())) problems.push(`[${m.type()}] ${m.text()}`);
    if (!quiet && m.type() !== 'debug') console.log(`  page ${m.type()}: ${m.text().slice(0, 2000)}`);
  });
  page.on('pageerror', (e) => { problems.push(`[pageerror] ${e.message}`); console.log('  PAGE ERROR:', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
  await page.route('https://cdn.jsdelivr.net/npm/three@*/**', async (route) => {
    const rel = new URL(route.request().url()).pathname.replace(/^\/npm\/three@[^/]+\//, '');
    try {
      await route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: await readFile(join(ROOT, 'node_modules/three', rel)) });
    } catch { await route.fulfill({ status: 404, body: 'missing' }); }
  });
  await page.goto(`${srv.url}/${path.replace(/^\//, '')}`, { waitUntil: 'load' });
  return { page, context, browser, problems, url: srv.url, close: async () => { await browser.close(); srv.server.close(); } };
}
