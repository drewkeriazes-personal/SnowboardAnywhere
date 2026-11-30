// FEAT-421: src/pack/contract.json is this repo's copy of MapPacker's contract/pack-contract.json (FEAT-420), the values
// a pack and the game must agree on (MapPacker's docs/pack-format.md > Contract). MapPacker's copy is the source.
//
//   node tools/sync_contract.mjs              copy it from MapPacker's main on GitHub
//   node tools/sync_contract.mjs --from [p]   copy it from a MapPacker checkout (default: the sibling clone next to
//                                             this repo), to pair a game PR with a MapPacker PR before either lands
//   node tools/sync_contract.mjs --check      exit 1 when the copy differs from MapPacker's main (CI's repo-rules)
import fs from 'node:fs';
import path from 'node:path';
import { GAME, REPO } from './paths.mjs';
import { RESORTS_REPO } from './get_pack.mjs';

const OURS = path.join(GAME, 'src', 'pack', 'contract.json');
const REL = 'contract/pack-contract.json';
const MAIN_URL = `https://raw.githubusercontent.com/${RESORTS_REPO}/main/${REL}`;

async function source(args) {
  const i = args.indexOf('--from');
  if (i < 0) {
    const r = await fetch(MAIN_URL);
    if (!r.ok) throw new Error(`${MAIN_URL}: HTTP ${r.status}`);
    return { text: await r.text(), where: MAIN_URL };
  }
  const next = args[i + 1];
  const dir = next && !next.startsWith('--') ? next : path.resolve(REPO, '..', 'MapPacker-SnowboardAnywhere');
  const p = fs.statSync(dir).isDirectory() ? path.join(dir, ...REL.split('/')) : dir;
  return { text: fs.readFileSync(p, 'utf8'), where: p };
}

const args = process.argv.slice(2);
const { text, where } = await source(args);
const same = (a, b) => JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b));
if (args.includes('--check')) {
  if (same(text, fs.readFileSync(OURS, 'utf8'))) {
    console.log(`ok: src/pack/contract.json matches ${where}`);
  } else {
    console.log(`src/pack/contract.json differs from ${where}: run node tools/sync_contract.mjs (game/) and commit the copy`);
    process.exitCode = 1;
  }
} else {
  JSON.parse(text);   // refuse a file that is not JSON
  fs.writeFileSync(OURS, text);
  console.log(`src/pack/contract.json <- ${where}`);
}
