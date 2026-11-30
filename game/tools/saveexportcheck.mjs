// Save export check (FEAT-417): Settings > Gameplay > Saves > Export downloads one JSON file with every save, against a
// built dist/. Seeds a time trial best with a 10 Hz ghost, a legacy (pre BUG-055) ghost, an Outrun best, a press best, the
// run records, the day's totals, a favorite and a drop-in start, plus two keys that are not saves; opens the settings from
// the main menu, presses Export and reads the download: the format, version and date, every save key as stored (values
// parsed), the ghost's samples intact, and nothing else. Never waits for the session.
// node tools/saveexportcheck.mjs [pack] [--gpu | --headed | --cpu]   (run after `npx vite build`; exit 1 on a failed check)
import { launchBrowser } from './browser.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { DIST, PACKS } from './paths.mjs';
import { packDownloads } from './pack_routes.mjs';

const pack = process.argv.slice(2).filter((a) => !a.startsWith('--'))[0] ?? 'synth';
const t0 = Date.now();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const packRoutes = packDownloads(PACKS, { readCatalog: async () => ({ resorts: [] }) });
const server = http.createServer((req, res) => packRoutes(req, res, () => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const [root, rel] = u.startsWith('/packs/') ? [PACKS, u.slice('/packs/'.length)] : [DIST, u];
  const p = path.join(root, rel);
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}));
await new Promise((r) => server.listen(0, r));
const browser = await launchBrowser();
const fails = [];
const check = (name, ok, detail) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); if (!ok) fails.push(name); };

const samples = Array.from({ length: 31 }, (_, i) => ({ t: i / 10, x: i, y: -2 * i, z: 900 - i, h: 0.5, lg: 0, e: 0, f: 1 }));
const SAVES = {
  [`ghost:${pack}:course-a:real`]: { time: 3, splits: [1.5], samples, date: '2026-11-20T10:00:00.000Z', jumpMode: 'real' },
  [`ghost:${pack}:course-b`]: { time: 9.5, splits: [], samples: samples.slice(0, 3), date: '2026-10-01T10:00:00.000Z' },
  [`outrun:${pack}:normal:base`]: { score: 1234, time: 61.2, date: '2026-11-21' },
  [`pressBest:${pack}`]: 4.25,
  [`spawn:${pack}`]: { x: 10, y: 20, h: 1 },
  'run-pbs': { 'Main Street': { time: 80.5, speed: 21.3 } },
  'session-day': { date: '2099-1-1', vertical: 500, runs: 2, lifts: 1 },
  favoriteResorts: [pack],
};
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, acceptDownloads: true });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.addInitScript((saves) => {
  if (sessionStorage.getItem('saveexportcheck')) return;
  localStorage.clear(); sessionStorage.setItem('saveexportcheck', '1');
  for (const [k, v] of Object.entries(saves)) localStorage.setItem(k, JSON.stringify(v));
  localStorage.setItem('lastPack', 'not-a-save'); localStorage.setItem('releaseToasts', '["x"]');
}, SAVES);
await page.goto(`http://localhost:${server.address().port}/index.html?pack=${pack}&lowgfx`);
await page.waitForSelector('#menu button[data-a="settings"]', { timeout: 120000 });
await page.evaluate(() => document.querySelector('#menu button[data-a="settings"]').click());
await page.waitForSelector('#settings [data-row="saves-export"] button.act', { state: 'attached', timeout: 10000 });
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 10000 }),
  page.evaluate(() => document.querySelector('#settings [data-row="saves-export"] button.act').click()),
]);
const file = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
// what the game holds when the button is pressed (it may have migrated or rewritten a seeded save on load)
const stored = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
const want = Object.fromEntries(Object.entries(stored).filter(([k]) => k !== 'lastPack' && k !== 'releaseToasts' && k !== 'settings').map(([k, v]) => [k, JSON.parse(v)]));

check('one file named by the date', /^snowboardanywhere-saves-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), dl.suggestedFilename());
check('format, version 1 and an ISO date', file.format === 'snowboardanywhere-saves' && file.version === 1 && !Number.isNaN(Date.parse(file.exported)), JSON.stringify({ format: file.format, version: file.version, exported: file.exported }));
const ghost = file.saves[`ghost:${pack}:course-a:real`];
check('the seeded ghost and best, samples intact', ghost?.time === 3 && JSON.stringify(ghost.samples) === JSON.stringify(samples), `${ghost?.samples?.length} samples`);
check('every seeded save is in it', Object.keys(SAVES).every((k) => k in file.saves || (k === `ghost:${pack}:course-b` && `${k}:arcade` in file.saves)), Object.keys(file.saves).join(' '));
check('the saves as stored, nothing else', isDeepStrictEqual(file.saves, want),
  `file ${Object.keys(file.saves).sort().join(' ')} / stored ${Object.keys(want).sort().join(' ')}`);
check('the row says how many', /\d+ saves exported/.test(await page.evaluate(() => document.querySelector('#settings [data-row="saves-export"] .status').textContent)));
check('no console errors', errors.length === 0, errors.slice(0, 3).join(' / '));
await browser.close();
server.close();
console.log(`${fails.length ? `${fails.length} failed` : 'all ok'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(fails.length ? 1 : 0);
