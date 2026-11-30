// Pack reference export (FEAT-408, for the Unity port's PackReader parity test, EPIC-19 U-10). Loads the synthetic
// mountain in Node the way trace_record.mjs does (every tile of every height set and mask) and writes, as JSON:
// 10,000 seeded groundHeight samples (tree lines off and moguls at 0, so the DEM through the fine to far fallback
// chain) spread so every height set answers some, mask samples, the tree, shrub and rock record counts and the
// feature counts. Same pack, same file: run it twice and git shows no change.
// node tools/pack_export.mjs   (needs packs/synth: npm run get synth; writes tools/fixtures/pack/synth.json)
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { GAME, PACKS } from './paths.mjs';
import { installPackLoaders } from './png.mjs';

const OUT = path.join(GAME, 'tools', 'fixtures', 'pack', 'synth.json');
const FORMAT = 1;

installPackLoaders();

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'packexp-'));
const bundle = path.join(dir, 'pack.mjs');
await build({
  stdin: { contents: "export { Pack } from './src/pack/Pack.ts';", resolveDir: GAME, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error',
});
const { Pack } = await import(pathToFileURL(bundle).href);

const base = path.join(PACKS, 'synth').replaceAll('\\', '/');
if (!fs.existsSync(`${base}/meta.json`)) throw new Error('no packs/synth: run `npm run get synth` first');
const pack = await Pack.load(base, { treeLines: false });
pack.setMoguls(0, 0);
const masks = { mask: pack.mask, ao: pack.ao, dir: pack.dir, moguls: pack.moguls, traffic: pack.traffic };
const sets = [...pack.sets, ...Object.values(masks)].filter(Boolean);
for (const s of sets) s.request(-1e9, -1e9, 1e9, 1e9);
while (sets.some((s) => s.inFlight > 0)) await new Promise((r) => setTimeout(r, 5));
for (const s of sets) if (!s.request(-1e9, -1e9, 1e9, 1e9)) throw new Error(`a tile of ${s.baseUrl} did not load`);

// mulberry32: the points only need to be the same every run
let seed = 402;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const names = ['fine', 'coarse', 'mid', 'far'];
const named = names.map((n) => pack[n]).filter(Boolean);
const box = (s, pad = 0) => [s.meta.minX - pad, s.meta.minY - pad, s.meta.maxX + pad, s.meta.maxY + pad];
const inBox = (b, x, y) => x >= b[0] && x < b[2] && y >= b[1] && y < b[3];
/** a point in box `b` outside box `hole` (when given) */
const pick = (b, hole) => {
  for (;;) {
    const x = b[0] + rand() * (b[2] - b[0]), y = b[1] + rand() * (b[3] - b[1]);
    if (!hole || !inBox(hole, x, y)) return [x, y];
  }
};
/** a point within `w` m of a set's edge, either side (the partial-sample averages and the hand-over to the next set) */
const edge = (s, w) => {
  const b = box(s, w);
  for (;;) { const p = pick(b); if (!inBox(box(s, -w), p[0], p[1])) return p; }
};
// 10,000 points: 8,500 with every tile loaded (each set's own area outside the finer ones, every edge, and past the
// far set), then 1,500 with some tiles dropped as if still streaming, so the coarse set answers under the fine one
const points = [];
const add = (n, f) => { for (let i = 0; i < n; i++) points.push(f()); };
add(3500, () => pick(box(pack.fine)));
add(1000, () => edge(pack.fine, 6));
add(750, () => pick(box(pack.mid), box(pack.fine)));
add(250, () => edge(pack.mid, 40));
add(1750, () => pick(box(pack.far), box(pack.mid)));
add(750, () => edge(pack.far, 300));
add(500, () => pick(box(pack.far, 20000), box(pack.far)));

/** which set answers (pack.sets order, as Pack.baseHeight walks it), -1 for the floor of the range */
const answer = (x, y) => pack.sets.findIndex((s) => s.contains(x, y) && !Number.isNaN(s.sample(x, y)));
const sample = ([x, y]) => {
  const h = pack.groundHeight(x, y);
  if (h !== pack.demHeight(x, y)) throw new Error(`groundHeight ${h} is not the DEM ${pack.demHeight(x, y)} at ${x}, ${y}`);
  return [x, y, h, answer(x, y)];
};
const heights = points.map(sample);

// streaming: every other fine tile and two corner mid tiles not loaded (HeightSet keys tiles ty * 4096 + tx)
const dropped = { fine: [], mid: [[0, 0], [pack.mid.meta.tilesX - 1, pack.mid.meta.tilesY - 1]] };
for (let ty = 0; ty < pack.fine.meta.tilesY; ty++) for (let tx = 0; tx < pack.fine.meta.tilesX; tx++) if ((tx + ty) % 2) dropped.fine.push([tx, ty]);
for (const [k, list] of Object.entries(dropped)) for (const [tx, ty] of list) pack[k].tiles.delete(ty * 4096 + tx);
const midTile = ([tx, ty]) => { const m = pack.mid.meta, s = pack.mid.size; return [m.minX + tx * s, m.minY + ty * s, m.minX + (tx + 1) * s, m.minY + (ty + 1) * s]; };
const streamPts = [];
for (let i = 0; i < 1000; i++) streamPts.push(pick(box(pack.fine)));
for (let i = 0; i < 500; i++) streamPts.push(pick(midTile(dropped.mid[i % 2])));
const streaming = streamPts.map(sample);

const bySet = {};
for (const [, , , i] of [...heights, ...streaming]) { const k = i < 0 ? 'none' : names[named.indexOf(pack.sets[i])]; bySet[k] = (bySet[k] ?? 0) + 1; }

// mask samples: nearest and bilinear for the RGBA mask, nearest for the one-channel sets
const mb = [pack.mask.meta.minX, pack.mask.meta.minY, pack.mask.meta.minX + pack.mask.meta.tilesX * pack.mask.size, pack.mask.meta.minY + pack.mask.meta.tilesY * pack.mask.size];
const maskSamples = [];
for (let i = 0; i < 1000; i++) {
  const [x, y] = pick(mb), m = { x, y };
  for (const [k, s] of Object.entries(masks)) if (s) m[k] = s.sample(x, y).slice(0, k === 'mask' || k === 'traffic' ? 4 : 1);
  m.maskBilinear = pack.mask.sampleBilinear(x, y).slice();
  maskSamples.push(m);
}

// instance records: Float32 x 6 per record in every listed cell
const inst = pack.meta.instances, records = {};
for (const kind of ['trees', 'shrubs', 'rocks']) {
  const cells = inst[`${kind.slice(0, -1)}Cells`] ?? [];
  let n = 0;
  for (const c of cells) n += fs.statSync(`${base}/${kind}/${c}.bin`).size / 24;
  records[kind] = { cells: cells.length, records: n };
}
const features = Object.fromEntries(Object.entries(pack.features).map(([k, v]) => [k, v.length]));
features.runPoints = pack.features.runs.reduce((a, r) => a + r.points.length, 0);
features.liftTowers = pack.features.lifts.reduce((a, l) => a + l.towers.length, 0);

const out = {
  format: FORMAT, pack: 'synth', build: pack.meta.build, seed: 402,
  groundHeight: { note: 'tree lines off, moguls 0: the DEM through the fine to far fallback chain', fields: ['x', 'y', 'h', 'set'], sets: pack.sets.map((s) => names[named.indexOf(s)]), bySet, samples: heights, streaming: { dropped, samples: streaming } },
  masks: { samples: maskSamples },
  records, features,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const text = `${JSON.stringify(out)}\n`;
fs.writeFileSync(OUT, text);
console.log(`${path.relative(GAME, OUT)}: ${heights.length + streaming.length} heights (${Object.entries(bySet).map(([k, v]) => `${k} ${v}`).join(', ')}), ${maskSamples.length} mask samples, ${records.trees.records} trees, ${features.runs} runs, ${(text.length / 1024).toFixed(0)} KB`);
fs.rmSync(dir, { recursive: true, force: true });
