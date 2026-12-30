// The page as it is published: one script, one stylesheet, one document, in dist/, with the 3D library inside. The sources need none of
// this; it only spares a reader on a slow line a hundred small requests, any one of which could fail.
//   node tools/build.mjs [--json out.json]     (--json: the file list in the shape the publishing tool wants)
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from './serve.mjs';

const OUT = join(ROOT, 'dist'), args = process.argv.slice(2);
const page = await readFile(join(ROOT, 'index.html'), 'utf8');
const sheets = [...page.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)">\n?/g)], entry = /<script type="module" src="([^"]+)"/.exec(page);

await rm(OUT, { recursive: true, force: true }); // only ever holds what this script wrote
await mkdir(OUT, { recursive: true });
const common = { bundle: true, minify: true, write: false, legalComments: 'none', target: ['chrome111', 'firefox113', 'safari16.4'], logLevel: 'warning' };
const js = await build({ ...common, entryPoints: [join(ROOT, entry[1])], format: 'esm', legalComments: 'eof', alias: { three: join(ROOT, 'node_modules/three/build/three.module.js') } });
const css = await build({ ...common, stdin: { contents: sheets.map((m) => `@import "./${m[1]}";`).join('\n'), resolveDir: ROOT, loader: 'css' } });

const html = page
  .replace(sheets[0][0], `<link rel="stylesheet" href="app.css">\n<link rel="modulepreload" href="app.js">\n`)
  .replace(/<link rel="stylesheet" href="css\/[^"]+">\n?/g, '')
  .replace(/<script type="importmap">.*?<\/script>\n?/, '')
  .replace(entry[0], '<script type="module" src="app.js"');
// On Vercel the page knows its own address, which link previews need: they only take a full one.
const home = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const about = 'Hold the beam on the sea and the water glows. Ships follow the glow home. Twelve nights at a lighthouse, 1899.';
const preview = home ? `<meta name="description" content="${about}">
<meta property="og:title" content="Merrow Light">
<meta property="og:description" content="${about}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://${home}/">
<meta property="og:image" content="https://${home}/preview.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
` : '';
if (home) await copyFile(join(ROOT, 'preview.jpg'), join(OUT, 'preview.jpg'));
const files = { 'index.html': html.replace('<link rel="preconnect"', () => `${preview}<link rel="preconnect"`), 'app.js': js.outputFiles[0].text, 'app.css': css.outputFiles[0].text };
for (const [name, text] of Object.entries(files)) {
  await writeFile(join(OUT, name), text);
  console.log(`${name.padEnd(12)} ${(text.length / 1024).toFixed(0).padStart(5)} KB, ${(gzipSync(text).length / 1024).toFixed(0)} KB on the wire`);
}
const at = args.indexOf('--json');
if (at >= 0) await writeFile(args[at + 1], JSON.stringify(Object.keys(files).map((as) => ({ as, path: join(OUT, as) })), null, 1));
