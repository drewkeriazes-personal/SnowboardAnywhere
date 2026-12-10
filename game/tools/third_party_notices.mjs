// FEAT-650: THIRD-PARTY-NOTICES.txt for the release zip. Lists the npm packages the bundlers actually put in (Vite's
// output chunks, esbuild's metafile), each with its licence text, and the Node.js runtime the launcher is a copy of.
// The licences (MIT, Apache-2.0, ...) require their notices to ship with every copy.
import fs from 'node:fs';
import path from 'node:path';

const LICENCE_FILE = /^(licen[cs]e|copying|notice)(\.|-|$)/i;

/** A Vite plugin that adds the path of every module in the build's output chunks to `into`. */
export function collectBundled(into) {
  return {
    name: 'third-party-notices',
    generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) if (chunk.type === 'chunk') for (const id of Object.keys(chunk.modules)) into.add(id);
    },
  };
}

/** The node_modules package folder a bundled module comes from, or null for the project's own code. */
function packageDir(id) {
  const file = path.resolve(id.replace(/^\0/, '').split('?')[0]).replaceAll('\\', '/');
  const at = file.lastIndexOf('/node_modules/');
  if (at < 0) return null;
  const rest = file.slice(at + '/node_modules/'.length).split('/');
  return path.resolve(file.slice(0, at), 'node_modules', ...rest.slice(0, rest[0].startsWith('@') ? 2 : 1));
}

/** Fetch a text file, or throw saying what it was for. */
async function fetchText(url, what) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch((e) => ({ ok: false, status: e.message }));
  if (!r.ok) throw new Error(`package: could not fetch ${what} from ${url} (${r.status})`);
  return r.text();
}

/** A package's own licence and notice files; without any, the SPDX text of its package.json `license`. */
async function licenceText(dir, pkg) {
  const files = fs.readdirSync(dir).filter((f) => LICENCE_FILE.test(f)).sort();
  if (files.length) return files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim()).join('\n\n');
  if (!/^[\w.+-]+$/.test(pkg.license ?? '')) throw new Error(`package: ${pkg.name}@${pkg.version} is bundled but has no licence file and no single SPDX "license" field (${dir})`);
  return fetchText(`https://raw.githubusercontent.com/spdx/license-list-data/main/text/${pkg.license}.txt`, `the ${pkg.license} text for ${pkg.name}`);
}

/** Node's LICENSE (it lists the licences of Node's own bundled deps) from the install running this, else from GitHub. */
async function nodeLicence() {
  const bin = path.dirname(process.execPath);
  const local = [path.join(bin, 'LICENSE'), path.join(bin, '..', 'LICENSE')].find((f) => fs.existsSync(f));
  if (local) return fs.readFileSync(local, 'utf8').trim();
  return (await fetchText(`https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`, 'the Node.js LICENSE')).trim();
}

/** Write the notices file for the bundled module paths `ids` (absolute, or relative to the current folder). Returns the package count. */
export async function writeNotices(file, ids, version, eol) {
  const packages = new Map(); // name@version -> package folder
  for (const id of ids) {
    const dir = packageDir(id);
    if (!dir) continue;
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    packages.set(`${pkg.name}@${pkg.version}`, { dir, pkg });
  }
  const byText = new Map(); // licence text -> the packages under it, so the Apache-2.0 firebase packages share one copy
  for (const key of [...packages.keys()].sort()) {
    const { dir, pkg } = packages.get(key);
    const text = (await licenceText(dir, pkg)).trim();
    byText.set(text, [...(byText.get(text) ?? []), `${pkg.name} ${pkg.version} (${pkg.license ?? 'see below'})`]);
  }
  const rule = '='.repeat(80);
  const out = [
    `SnowboardAnywhere ${version} includes the third-party software below. Each section names the packages and then`,
    'the licence they are distributed under.',
    '',
    ...[...byText].flatMap(([text, names]) => [rule, ...names, rule, '', text, '']),
    rule, `Node.js ${process.version} (the runtime inside the launcher)`, rule, '', await nodeLicence(), '',
  ].join('\n');
  fs.writeFileSync(file, eol === '\n' ? out : out.replace(/\r?\n/g, eol));
  return packages.size;
}
