// Physics trace recorder (FEAT-398, for the Unity port's parity tests, EPIC-19). Rides the Rider from scripted inputs
// with no browser and writes, per trace, the seed, the ground, the state after reset, each frame's dt and input, and
// the full rider state after every 1/120 s step. Five cases (carve, brake, jump, moguls, crash), each on an exact
// plane and on the synthetic mountain with every tile loaded and the colliders fixed (all its trees, nothing added
// while riding). The format is in docs/developer-guide.md > Physics traces. Same code, same files: run it twice
// and git shows no change.
// node tools/trace_record.mjs [case ...]   (needs packs/synth: npm run get synth; writes tools/fixtures/traces/)
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { GAME, PACKS } from './paths.mjs';
import { decodePng } from './png.mjs';

const OUT = path.join(GAME, 'tools', 'fixtures', 'traces');
const FORMAT = 1;

// ---------------------------------------------------------------- the pack loaders, in Node
// Pack reads files with fetch and decodes tiles with createImageBitmap and a canvas; these stand in for them with
// the exact bytes (as the game's WebGL decode returns them: no premultiplying)
globalThis.fetch = async (url) => {
  const p = String(url);
  return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response(null, { status: 404 });
};
globalThis.createImageBitmap = async (blob) => ({ ...decodePng(Buffer.from(await blob.arrayBuffer())), close() {} });
globalThis.OffscreenCanvas = class {
  constructor(w, h) { this.w = w; this.h = h; }
  getContext(kind) {
    if (kind !== '2d') return null; // no WebGL: MaskSet takes the canvas path
    let px = null;
    return { drawImage: (bmp) => { px = bmp.data; }, getImageData: () => ({ data: px }) };
  }
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trace-'));
const bundle = path.join(dir, 'sim.mjs');
await build({
  stdin: { contents: "export { Rider } from './src/sim/Rider.ts'; export { Collider } from './src/sim/Collider.ts'; export { Pack } from './src/pack/Pack.ts'; export { mogulHeight } from './src/terrain/Moguls.ts';", resolveDir: GAME, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error',
});
const { Rider, Collider, Pack, mogulHeight } = await import(pathToFileURL(bundle).href);

// ---------------------------------------------------------------- grounds
const D = Math.PI / 180;
/** a plane falling toward +y at `deg` (the fall line is heading 0), as fallcheck rides */
function plane(deg) {
  const t = Math.tan(deg * D), k = 1 / Math.hypot(t, 1);
  return {
    mask: null, coarseFallbacks: 0, mogulAmp: () => 0,
    groundHeight: (x, y) => -t * y,
    groundNormal: (x, y, o = [0, 0, 1]) => { o[0] = 0; o[1] = t * k; o[2] = k; return o; },
  };
}
/** mogulcheck's bump run: a plane falling toward -y at `deg` (heading PI) with a mogul field of `amp` that starts
 *  10 to 15 m below the start, normals by central differences 0.25 m apart, an all-zero mask */
function mogulPlane(deg, amp) {
  const SL = Math.tan(deg * D);
  const runIn = (y) => { const t = Math.min(1, Math.max(0, (-10 - y) / 5)); return t * t * (3 - 2 * t); };
  const h = (x, y) => SL * y + mogulHeight(x, y, amp * runIn(y), 0, -SL, 0);
  return {
    coarseFallbacks: 0,
    mask: { sample: (_x, _y, o = [0, 0, 0, 0]) => { o[0] = o[1] = o[2] = o[3] = 0; return o; } },
    mogulAmp: () => amp,
    groundHeight: h,
    groundNormal: (x, y, o = [0, 0, 0]) => {
      const e = 0.25, dx = (h(x + e, y) - h(x - e, y)) / (2 * e), dy = (h(x, y + e) - h(x, y - e)) / (2 * e), l = Math.hypot(dx, dy, 1);
      o[0] = -dx / l; o[1] = -dy / l; o[2] = 1 / l; return o;
    },
  };
}

/** the synthetic mountain with every terrain and mask tile loaded and every tree in the collider */
async function synth() {
  const base = path.join(PACKS, 'synth').replaceAll('\\', '/');
  if (!fs.existsSync(`${base}/meta.json`)) throw new Error('no packs/synth: run `npm run get synth` first');
  const pack = await Pack.load(base);
  const sets = [...pack.sets, pack.mask, pack.ao, pack.dir, pack.moguls, pack.traffic].filter(Boolean);
  for (const s of sets) s.request(-1e9, -1e9, 1e9, 1e9);
  while (sets.some((s) => s.inFlight > 0)) await new Promise((r) => setTimeout(r, 5));
  for (const s of sets) if (!s.request(-1e9, -1e9, 1e9, 1e9)) throw new Error(`a tile of ${s.baseUrl} did not load`);
  // every tree as Vegetation puts it in the collider; no shrubs, rocks, generated stems or tree wells
  const collider = new Collider();
  for (const key of pack.meta.instances.treeCells) {
    const d = new Float32Array(fs.readFileSync(`${base}/trees/${key}.bin`).buffer.slice(0));
    for (let i = 0; i < d.length; i += 6) collider.add(d[i], d[i + 1], Math.max(0.15, d[i + 3] * 0.02), d[i + 2] - 1, d[i + 2] + d[i + 3], 0, NaN);
  }
  return { pack, collider };
}

// ---------------------------------------------------------------- cases
const input = (o = {}) => ({ steer: 0, tuck: false, brake: false, jumpHeld: false, jumpReleased: false, grab: false, squat: false, skate: false, lean: 0, balance: 0, ...o });
/** each case: seconds to ride, the start speed (m/s along the heading) and the input at time t (s) */
const CASES = {
  carve: { secs: 6, v: 10, input: (t) => input({ steer: t < 0.5 ? 0 : Math.sin(Math.PI * (t - 0.5) / 1.2) > 0 ? 0.8 : -0.8 }) },
  brake: { secs: 4, v: 14, input: (t) => input({ brake: t >= 1 }) },
  jump: { secs: 4, v: 10, input: (t, prev) => input({ jumpHeld: t >= 0.5 && t < 1, jumpReleased: t >= 1 && prev.jumpHeld, steer: t >= 1 && t < 1.6 ? 1 : 0 }) },
  moguls: { secs: 6, v: 8, input: (t) => input({ steer: 0.3 * Math.sin(2 * Math.PI * t / 1.5) }) },
  crash: { secs: 5, v: 12, input: () => input() },
};
/** frame lengths cycle through these, so the 1/120 s accumulator carries remainders as it does in the game */
const DTS = [1 / 60, 1 / 72, 1 / 50, 1 / 60];

/** where each case starts on the synthetic mountain: Ridge Run (groomed) for the riding, Fall Line for the bumps,
 *  and 20 m uphill of the first tree near Ridge Run, heading at it, for the crash */
function synthStart(name, world) {
  if (name === 'moguls') return { x: 305, y: -400, heading: 0 };
  if (name !== 'crash') return { x: 781, y: -400, heading: 0 };
  let hits = [];
  for (let y = -600; !hits.length; y += 10) hits = world.collider.near(781, y, 40);
  hits.sort((a, b) => Math.abs(a[0] - 781) - Math.abs(b[0] - 781) || a[1] - b[1]);
  const [tx, ty] = hits[0];
  return { x: tx, y: ty - 12, heading: 0 };
}

/** rider state as flat [name, value] pairs: every own field but the pack, the collider, scratch arrays and
 *  callbacks; the rng as its state word */
const SKIP = new Set(['pack', 'collider', 'exposure', 'maskTmp', 'lineTmp', 'coverTmp', 'exposureTmp', 'skateIn', 'lastWarn']);
function flatten(r) {
  const out = [];
  const walk = (pre, v) => {
    if (typeof v === 'function' || v === null) return;
    if (typeof v === 'object') { for (const k of Object.keys(v)) walk(pre ? `${pre}.${k}` : k, v[k]); return; }
    out.push([pre, v]);
  };
  for (const k of Object.keys(r)) {
    if (SKIP.has(k)) continue;
    if (k === 'rng') out.push(['rng.s', r.rng.s]);
    else walk(k, r[k]);
  }
  return out;
}

/** JSON with Infinity, -Infinity and NaN as strings (JSON has no such numbers) */
const json = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'number' && !Number.isFinite(x) ? String(x) : x));

function record(name, groundKind, world) {
  const c = CASES[name], seed = 1;
  let ground, pack, collider = null, start;
  if (groundKind === 'plane') {
    const deg = name === 'brake' ? 25 : 20;
    if (name === 'moguls') { ground = { kind: 'mogulPlane', deg: 25, amp: 1 }; pack = mogulPlane(25, 1); start = { x: 0, y: 0, heading: Math.PI }; }
    else { ground = { kind: 'plane', deg }; pack = plane(deg); start = { x: 0, y: 0, heading: 0 }; }
    if (name === 'crash') {
      collider = new Collider();
      const tree = [0, 15, 0.3, pack.groundHeight(0, 15) - 1, pack.groundHeight(0, 15) + 12];
      collider.add(...tree, 0, NaN);
      ground.cylinders = [tree];
    }
  } else {
    pack = world.pack; collider = world.collider; start = synthStart(name, world);
    ground = { kind: 'pack', pack: 'synth', build: pack.meta.build, tiles: 'all', treeLines: 'as Pack.load', mogulScale: pack.mogulScale, mogulCreep: pack.mogulCreep, treeCells: pack.meta.instances.treeCells, cylinders: collider.cylinderCount };
  }
  const r = new Rider(pack, collider);
  r.reset(start.x, start.y, start.heading, seed);
  if (groundKind === 'plane' && name !== 'moguls') r.surface.groomed = 1;
  r.surface.worn ??= 0; // set by every step; here so the first state has the same fields
  const n = pack.groundNormal(r.x, r.y, [0, 0, 1]);
  r.vx = Math.sin(start.heading) * c.v; r.vy = Math.cos(start.heading) * c.v;
  r.vz = -(n[0] * r.vx + n[1] * r.vy) / n[2]; // along the snow
  const first = flatten(r), fields = first.map(([k]) => k);
  const values = () => {
    const f = flatten(r);
    if (f.length !== fields.length || f.some(([k], i) => k !== fields[i])) throw new Error(`${name}: the rider's fields changed while riding`);
    return f.map(([, v]) => v);
  };
  let steps = [];
  r.onStep = () => steps.push(values());
  const lines = [];
  let t = 0, prev = input(), crashed = false;
  for (let f = 0; t < c.secs; f++) {
    const dt = DTS[f % DTS.length], inp = c.input(t, prev);
    const given = { ...inp };
    r.lastHit = ''; r.hitSpeed = 0; // RideFrame clears these before each frame
    r.update(dt, inp);
    lines.push(json({ dt, input: given, steps }));
    steps = []; prev = given; t += dt; crashed ||= r.crashed > 0;
  }
  const head = { format: FORMAT, name: `${name}-${groundKind}`, seed, step: 1 / 120, ground, start: { ...start, v: c.v }, fields, initial: first.map(([, v]) => v) };
  const text = `${json(head).slice(0, -1)},"frames":[\n${lines.join(',\n')}\n]}\n`;
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `${name}-${groundKind}.json`);
  fs.writeFileSync(file, text);
  console.log(`${path.relative(GAME, file)}: ${lines.length} frames, ${r.steps} steps, ${(text.length / 1024).toFixed(0)} KB, ends at ${r.speed.toFixed(1)} m/s${crashed ? ', crashed' : ''}${r.onGround ? '' : ', in the air'}`);
}

const want = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const names = want.length ? want : Object.keys(CASES);
for (const n of names) if (!CASES[n]) throw new Error(`no case ${n}; cases: ${Object.keys(CASES).join(', ')}`);
const world = await synth();
for (const n of names) for (const g of ['plane', 'synth']) record(n, g, world);
fs.rmSync(dir, { recursive: true, force: true });
