#!/usr/bin/env node
/**
 * Rebuilds public/dc (Washington, D.C.) from the real city model:
 *   https://github.com/gregmiller00/open-dc
 * pinned at the commit in scripts/open-dc-pin.txt.
 *
 * Usage:
 *   node scripts/build-dc-site.mjs <path-to-open-dc-checkout> [--patch-only]
 *   (or set OPEN_DC_DIR)
 * Run `npm install` (or `bun install`) in the checkout first: the bundle resolves three,
 * three-mesh-bvh, n8ao and esbuild from its node_modules.
 *
 * Local changes are recorded in scripts/open-dc-integration.patch: they add the lean host
 * entry (src/main-dc.js + src/modules/external.js) that loads only the static city modules
 * (ground, grass, landmarks, buildings, trees, props, signs, bikeway) and exposes the host
 * bridge (window.__dc). They also add a reduced streaming view while the loading gate waits,
 * explicit texture startup with tier-aware reloads, a safe quality setter, and optional map
 * layers. Recoverable asset failures in ground, trees and textures are logged as warnings so a
 * missing decoration does not stop the game. Unused data (traffic, people, buses, metro, life,
 * roads, signals, places, per-tile minimap images) is not copied. City data, textures and
 * licence files stay upstream originals. The checkout is bundled only through src/main-dc.js.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(repo, 'public', 'dc');
const args = process.argv.slice(2);
const patchOnly = args.includes('--patch-only');
const srcArg = args.find((a) => !a.startsWith('--')) ?? process.env.OPEN_DC_DIR;
if (!srcArg) {
  console.error('Usage: node scripts/build-dc-site.mjs <path-to-open-dc-checkout> [--patch-only]');
  process.exit(1);
}
const src = resolve(srcArg);
if (!existsSync(join(src, 'src', 'core', 'app.js')) || !existsSync(join(src, 'src', 'modules', 'ground.js'))) {
  console.error(`Not an open-dc checkout: ${src}`);
  process.exit(1);
}

// 1. Apply the recorded integration patch (new files and edits on top of the pinned commit).
const patchFile = join(repo, 'scripts', 'open-dc-integration.patch');
if (!existsSync(join(src, 'src', 'main-dc.js')) || !existsSync(join(src, 'src', 'modules', 'external.js'))) {
  const check = spawnSync('git', ['apply', '--check', patchFile], { cwd: src, encoding: 'utf8' });
  if (check.status !== 0) {
    console.error('scripts/open-dc-integration.patch does not apply cleanly:\n' + (check.stderr || check.stdout));
    process.exit(1);
  }
  const applied = spawnSync('git', ['apply', '--whitespace=nowarn', patchFile], { cwd: src, stdio: 'inherit' });
  if (applied.status !== 0) process.exit(applied.status ?? 1);
  console.log('applied scripts/open-dc-integration.patch');
}
if (patchOnly) process.exit(0);

// 2. Bundle the lean entry with the checkout's esbuild.
const require = createRequire(join(src, 'package.json'));
const { build } = require('esbuild');
const bundle = await build({
  entryPoints: [join(src, 'src', 'main-dc.js')],
  bundle: true,
  format: 'esm',
  minify: true,
  write: false,
  target: 'es2022',
  logLevel: 'warning',
  absWorkingDir: src,
});
const appJs = bundle.outputFiles[0].contents;

// 3. Assemble public/dc.
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'app.js'), appJs);
writeFileSync(
  join(out, 'index.html'),
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Washington, D.C. — Open DC</title><script src="../game-fault.js"></script>\n' +
    '<style>html,body{margin:0;height:100%;overflow:hidden;background:#0e1420}#c{position:fixed;inset:0;width:100%;height:100%;display:block;outline:none}</style></head>\n' +
    '<body><canvas id="c" tabindex="0"></canvas><script type="module" src="app.js"></script></body></html>\n',
);

const pub = join(src, 'public');
const skip = (name) => /(^\.DS_Store$|\.tmp$|^bldtest$|^_test\.|^bldrec_test\.bin$)/.test(name);
function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (skip(entry.name)) continue;
    const a = join(from, entry.name), b = join(to, entry.name);
    if (entry.isDirectory()) copyDir(a, b);
    else writeFileSync(b, readFileSync(a));
  }
}

copyDir(join(pub, 'data', 'landmarks'), join(out, 'data', 'landmarks'));
for (const dir of ['ground', 'groundfar', 'bld', 'bldfar', 'signs', 'props', 'trees', 'tex', 'nav']) {
  copyDir(join(pub, 'data', dir), join(out, 'data', dir));
}
for (const file of [
  'terrain.bin', 'waterdepth.bin', 'bldrec.bin', 'bldsigns.json', 'brands.json',
  'metro_entrances.json', 'cabi.json', 'streets.json', 'bikeway.bin',
]) {
  const from = join(pub, 'data', file);
  if (!existsSync(from)) { console.error(`open-dc data file missing: data/${file}`); process.exit(1); }
  writeFileSync(join(out, 'data', file), readFileSync(from));
}
mkdirSync(join(out, 'ui', 'map'), { recursive: true });
writeFileSync(join(out, 'ui', 'map', 'all.webp'), readFileSync(join(pub, 'ui', 'map', 'all.webp')));
for (const file of ['LICENSE', 'DATA_LICENSES.md', 'THIRD_PARTY_NOTICES.txt']) {
  const from = join(src, file);
  if (existsSync(from)) writeFileSync(join(out, file), readFileSync(from));
}

// 4. Self-check: every tile listed in a shipped index exists, and every landmark keeps its LODs.
const problems = [];
for (const dir of ['ground', 'bld', 'signs', 'props', 'bldfar']) {
  const idx = JSON.parse(readFileSync(join(out, 'data', dir, 'index.json'), 'utf8'));
  for (const k of idx.tiles || idx) {
    if (!existsSync(join(out, 'data', dir, `${k}.bin`))) problems.push(`data/${dir}/${k}.bin`);
  }
}
const landmarks = JSON.parse(readFileSync(join(out, 'data', 'landmarks', 'index.json'), 'utf8'));
for (const m of landmarks) {
  if (m.id[0] === '_') continue;
  for (const l of [0, 1, 2, 'c']) {
    if (!existsSync(join(out, 'data', 'landmarks', `${m.id}.${l}.bin`))) problems.push(`data/landmarks/${m.id}.${l}.bin`);
  }
}
if (problems.length) {
  console.error('public/dc is incomplete:\n  ' + problems.slice(0, 20).join('\n  '));
  process.exit(1);
}

let n = 0, bytes = 0;
const walk = (d) => {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else { n++; bytes += statSync(p).size; }
  }
};
walk(out);
console.log(`public/dc: ${n} files, ${(bytes / 1e6).toFixed(0)} MB, script ${(appJs.length / 1e6).toFixed(2)} MB`);
